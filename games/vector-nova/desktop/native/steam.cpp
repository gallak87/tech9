// Node-API, main process only. Steam IDs and API call handles stay decimal
// strings across the JS boundary. All calls and dispatch run on one thread.
#include <node_api.h>
#include <steam/steam_api.h>
#include <string>
#include <cstdlib>
#include <map>

namespace {
constexpr int kGridSize = 10;
bool active = false;
CSteamID currentRoom;
HSteamListenSocket listener = k_HSteamListenSocket_Invalid;
std::map<uint64, HSteamNetConnection> peers;

bool member(uint64 user) {
  if (!currentRoom.IsValid() || !user) return false;
  auto mm = SteamMatchmaking();
  const int count = mm->GetNumLobbyMembers(currentRoom);
  for (int i=0; i<count && i<kGridSize; ++i)
    if (mm->GetLobbyMemberByIndex(currentRoom,i).ConvertToUint64()==user) return true;
  return false;
}
void closeSockets() {
  auto net = SteamNetworkingSockets();
  for (auto &p: peers) net->CloseConnection(p.second,0,"Left race",false);
  peers.clear();
  if (listener) net->CloseListenSocket(listener);
  listener = k_HSteamListenSocket_Invalid;
  currentRoom.Clear();
}
bool openSockets(CSteamID lobby) {
  closeSockets();
  currentRoom = lobby;
  auto owner = SteamMatchmaking()->GetLobbyOwner(lobby);
  auto net = SteamNetworkingSockets();
  if (owner==SteamUser()->GetSteamID()) {
    listener = net->CreateListenSocketP2P(1749,0,nullptr);
    return listener!=k_HSteamListenSocket_Invalid;
  }
  SteamNetworkingIdentity remote;
  remote.SetSteamID(owner);
  auto conn=net->ConnectP2P(remote,1749,0,nullptr);
  if (!conn) return false;
  peers[owner.ConvertToUint64()]=conn;
  return true;
}
void connection(const SteamNetConnectionStatusChangedCallback_t &event) {
  auto net = SteamNetworkingSockets();
  auto conn = event.m_hConn;
  auto user = event.m_info.m_identityRemote.GetSteamID64();
  auto state = event.m_info.m_eState;
  if (state==k_ESteamNetworkingConnectionState_Connecting && event.m_info.m_hListenSocket) {
    if (listener && event.m_info.m_hListenSocket==listener && member(user)
        && !peers.count(user) && peers.size()<kGridSize-1 && net->AcceptConnection(conn)==k_EResultOK)
      peers[user]=conn;
    else net->CloseConnection(conn,0,"Room unavailable",false);
  } else if (state==k_ESteamNetworkingConnectionState_ClosedByPeer ||
             state==k_ESteamNetworkingConnectionState_ProblemDetectedLocally) {
    auto it=peers.find(user);
    if (it!=peers.end() && it->second==conn) peers.erase(it);
    net->CloseConnection(conn,0,nullptr,false);
  }
}
using Value = napi_value;
struct JS {
  napi_env env;
  Value object() { Value v; napi_create_object(env, &v); return v; }
  Value array() { Value v; napi_create_array(env, &v); return v; }
  Value str(const std::string &s) {
    Value v; napi_create_string_utf8(env, s.data(), s.size(), &v); return v;
  }
  Value flag(bool b) { Value v; napi_get_boolean(env, b, &v); return v; }
  Value num(int n) { Value v; napi_create_int32(env, n, &v); return v; }
  Value id(uint64 n) { return str(std::to_string(n)); }
  void set(Value o, const char *k, Value v) { napi_set_named_property(env, o, k, v); }
  void push(Value a, Value v) {
    uint32_t n; napi_get_array_length(env, a, &n); napi_set_element(env, a, n, v);
  }
  Value event(const char *type) {
    auto v = object(); set(v, "type", str(type)); return v;
  }
  Value identity() {
    auto v = object();
    set(v, "id", id(SteamUser()->GetSteamID().ConvertToUint64()));
    set(v, "name", str(SteamFriends()->GetPersonaName()));
    set(v, "appId", num(SteamUtils()->GetAppID()));
    set(v, "online", flag(SteamUser()->BLoggedOn()));
    set(v, "overlay", flag(SteamUtils()->IsOverlayEnabled()));
    return v;
  }
  template<class T>
  bool result(HSteamPipe pipe, SteamAPICallCompleted_t *call, T &data) {
    bool failed = false;
    return SteamAPI_ManualDispatch_GetAPICallResult(pipe, call->m_hAsyncCall,
        &data, sizeof(T), T::k_iCallback, &failed) && !failed;
  }
  Value lobby(CSteamID room, bool detail) {
    auto mm = SteamMatchmaking();
    auto v = object();
    set(v, "id", id(room.ConvertToUint64()));
    set(v, "tag", str(mm->GetLobbyData(room, "vn")));
    set(v, "rules", str(mm->GetLobbyData(room, "rules")));
    int count = mm->GetNumLobbyMembers(room);
    set(v, "count", num(count));
    if (detail) {
      set(v, "owner", id(mm->GetLobbyOwner(room).ConvertToUint64()));
      auto members = array();
      for (int i=0; i<count && i<kGridSize; ++i) {
        auto user = mm->GetLobbyMemberByIndex(room, i);
        auto member = object();
        set(member, "id", id(user.ConvertToUint64()));
        set(member, "name", str(SteamFriends()->GetFriendPersonaName(user)));
        set(member, "pilot", str(mm->GetLobbyMemberData(room, user, "pilot")));
        push(members, member);
      }
      set(v, "members", members);
    }
    return v;
  }
  Value complete(HSteamPipe pipe, SteamAPICallCompleted_t *call) {
    switch (call->m_iCallback) {
      case LobbyCreated_t::k_iCallback: {
        LobbyCreated_t data{};
        if (result(pipe,call,data) && data.m_eResult==k_EResultOK) return id(data.m_ulSteamIDLobby);
        break;
      }
      case LobbyEnter_t::k_iCallback: {
        LobbyEnter_t data{};
        if (result(pipe,call,data) && data.m_EChatRoomEnterResponse==k_EChatRoomEnterResponseSuccess)
          return id(data.m_ulSteamIDLobby);
        break;
      }
      case LobbyMatchList_t::k_iCallback: {
        LobbyMatchList_t data{};
        if (!result(pipe,call,data)) break;
        auto rooms = array();
        for (uint32 i=0; i<data.m_nLobbiesMatching && i<40; ++i)
          push(rooms, lobby(SteamMatchmaking()->GetLobbyByIndex(i),false));
        return rooms;
      }
      case LeaderboardFindResult_t::k_iCallback: {
        LeaderboardFindResult_t data{};
        if (result(pipe, call, data) && data.m_bLeaderboardFound) return id(data.m_hSteamLeaderboard);
        break;
      }
      case LeaderboardScoreUploaded_t::k_iCallback: {
        LeaderboardScoreUploaded_t data{};
        if (result(pipe, call, data) && data.m_bSuccess) {
          auto v = object();
          set(v, "rank", num(data.m_nGlobalRankNew));
          set(v, "previous", num(data.m_nGlobalRankPrevious));
          set(v, "improved", flag(data.m_bScoreChanged));
          return v;
        }
        break;
      }
      case LeaderboardScoresDownloaded_t::k_iCallback: {
        LeaderboardScoresDownloaded_t data{};
        if (!result(pipe, call, data)) break;
        auto rows = array();
        for (int i=0; i<data.m_cEntryCount; ++i) {
          LeaderboardEntry_t entry{};
          int32 ship = -1;
          if (!SteamUserStats()->GetDownloadedLeaderboardEntry(
                data.m_hSteamLeaderboardEntries, i, &entry, &ship, 1)) continue;
          auto v = object();
          set(v, "id", id(entry.m_steamIDUser.ConvertToUint64()));
          set(v, "name", str(SteamFriends()->GetFriendPersonaName(entry.m_steamIDUser)));
          set(v, "ms", num(entry.m_nScore));
          set(v, "rank", num(entry.m_nGlobalRank));
          set(v, "ship", num(ship));
          push(rows, v);
        }
        return rows;
      }
    }
    return flag(false);
  }
  Value poll() {
    Value out = array();
    HSteamPipe pipe = SteamAPI_GetHSteamPipe();
    SteamAPI_ManualDispatch_RunFrame(pipe);
    CallbackMsg_t msg;
    while (SteamAPI_ManualDispatch_GetNextCallback(pipe, &msg)) {
      if (msg.m_iCallback == SteamNetConnectionStatusChangedCallback_t::k_iCallback)
        connection(*reinterpret_cast<SteamNetConnectionStatusChangedCallback_t*>(msg.m_pubParam));
      if (msg.m_iCallback == LobbyDataUpdate_t::k_iCallback) {
        auto update = reinterpret_cast<LobbyDataUpdate_t*>(msg.m_pubParam);
        if (update->m_ulSteamIDLobby == update->m_ulSteamIDMember) {
          auto v = event("result");
          set(v,"call",str("preview:" + std::to_string(update->m_ulSteamIDLobby)));
          set(v,"data",update->m_bSuccess ? lobby(CSteamID(update->m_ulSteamIDLobby),false) : flag(false));
          push(out,v);
        }
      }
      if (msg.m_iCallback == GameLobbyJoinRequested_t::k_iCallback) {
        auto v = event("invite");
        set(v,"id",id(reinterpret_cast<GameLobbyJoinRequested_t*>(msg.m_pubParam)->m_steamIDLobby.ConvertToUint64()));
        push(out,v);
      }
      if (msg.m_iCallback == GameOverlayActivated_t::k_iCallback) {
        auto v = event("overlay");
        set(v, "open", flag(reinterpret_cast<GameOverlayActivated_t*>(msg.m_pubParam)->m_bActive));
        push(out, v);
      }
      if (msg.m_iCallback == SteamAPICallCompleted_t::k_iCallback) {
        auto call = reinterpret_cast<SteamAPICallCompleted_t*>(msg.m_pubParam);
        auto v = event("result");
        set(v, "call", id(call->m_hAsyncCall));
        set(v, "data", complete(pipe, call));
        push(out, v);
      }
      SteamAPI_ManualDispatch_FreeLastCallback(pipe);
    }
    auto net = SteamNetworkingSockets();
    for (auto &peer : peers) {
      SteamNetworkingMessage_t *batch[16];
      int n = net->ReceiveMessagesOnConnection(peer.second,batch,16);
      if (n<=0) continue;
      bool allowed = member(peer.first);
      for (int i=0; i<n; ++i) {
        auto m=batch[i];
        if (allowed && m->m_cbSize>0 && m->m_cbSize<=16384) {
          auto v=event("packet");
          set(v,"from",id(peer.first));
          set(v,"data",str(std::string(static_cast<const char*>(m->m_pData),m->m_cbSize)));
          push(out,v);
        }
        m->Release();
      }
    }
    return out;
  }
};

Value invoke(napi_env env, napi_callback_info info) {
  JS js{env};
  Value args[6]; size_t n = 6;
  napi_get_cb_info(env, info, &n, args, nullptr, nullptr);
  std::string a[6];
  for (size_t i = 0; i < n; ++i) {
    size_t len;
    if (napi_get_value_string_utf8(env, args[i], nullptr, 0, &len) != napi_ok || len > 65536)
      return js.flag(false);
    a[i].resize(len);
    napi_get_value_string_utf8(env, args[i], a[i].data(), len + 1, &len);
  }
  auto &op = a[0];
  if (op == "capacity") return js.num(kGridSize);
  if (op == "init" && !active) {
    SteamErrMsg error{};
    if (SteamAPI_InitEx(&error) != k_ESteamAPIInitResult_OK) {
      napi_throw_error(env, nullptr, error); return nullptr;
    }
    active = true;
    SteamAPI_ManualDispatch_Init();
    SteamNetworkingUtils()->InitRelayNetworkAccess();
    return js.identity();
  }
  if (!active) return js.flag(false);
  auto mm = SteamMatchmaking();
  if (op == "create") return js.id(mm->CreateLobby(
      a[1]=="public" ? k_ELobbyTypePublic : a[1]=="friends" ? k_ELobbyTypeFriendsOnly : k_ELobbyTypePrivate, kGridSize));
  if (op == "list") {
    mm->AddRequestLobbyListStringFilter("vn",a[1].c_str(),k_ELobbyComparisonEqual);
    mm->AddRequestLobbyListFilterSlotsAvailable(1);
    return js.id(mm->RequestLobbyList());
  }
  if (op == "friends") {
    auto rooms = js.array();
    auto friends = SteamFriends();
    int count = friends->GetFriendCount(k_EFriendFlagImmediate);
    for (int i=0; i<count; ++i) {
      FriendGameInfo_t info{};
      auto user = friends->GetFriendByIndex(i,k_EFriendFlagImmediate);
      if (friends->GetFriendGamePlayed(user,&info) && info.m_steamIDLobby.IsValid()
          && info.m_gameID.AppID()==SteamUtils()->GetAppID()) {
        js.push(rooms,js.id(info.m_steamIDLobby.ConvertToUint64()));
      }
    }
    return rooms;
  }
  CSteamID room(static_cast<uint64>(std::strtoull(a[1].c_str(),nullptr,10)));
  if (op=="connect") return js.flag(openSockets(room));
  if (op=="send") {
    auto p=peers.find(room.ConvertToUint64());
    if (p==peers.end() || !member(p->first) || a[2].size()>16384) return js.flag(false);
    auto flags = a[3]=="reliable" ? k_nSteamNetworkingSend_Reliable :
        k_nSteamNetworkingSend_UnreliableNoDelay;
    return js.flag(SteamNetworkingSockets()->SendMessageToConnection(
        p->second,a[2].data(),static_cast<uint32>(a[2].size()),flags,nullptr)==k_EResultOK);
  }
  if (op=="join") return js.id(mm->JoinLobby(room));
  if (op=="room") return js.lobby(room,true);
  if (op=="preview")
    return mm->RequestLobbyData(room) ? js.str("preview:" + a[1]) : js.flag(false);
  if (op=="rules") {
    if (!mm->SetLobbyData(room,"rules",a[2].c_str())) return js.flag(false);
    if (!mm->SetLobbyData(room,"vn",a[3].c_str())) return js.flag(false);
    return js.flag(mm->SetLobbyJoinable(room,a[4]=="open"));
  }
  if (op=="pilot") { mm->SetLobbyMemberData(room,"pilot",a[2].c_str()); return js.flag(true); }
  if (op=="leave") { closeSockets(); mm->LeaveLobby(room); return js.flag(true); }
  if (op=="invite") {
    if (!SteamUtils()->IsOverlayEnabled()) return js.flag(false);
    SteamFriends()->ActivateGameOverlayInviteDialog(room);
    return js.flag(true);
  }
  if (op == "presence") return js.flag(SteamFriends()->SetRichPresence("status", a[1].c_str()));
  if (op == "award") {
    bool earned = false;
    auto stats = SteamUserStats();
    return js.flag(stats->GetAchievement(a[1].c_str(), &earned) &&
        (earned || (stats->SetAchievement(a[1].c_str()) && stats->StoreStats())));
  }
  if (op == "find") return js.id(SteamUserStats()->FindLeaderboard(a[1].c_str()));
  if (op == "scores") {
    auto scope = a[2]=="friends" ? k_ELeaderboardDataRequestFriends :
        a[2]=="near" ? k_ELeaderboardDataRequestGlobalAroundUser : k_ELeaderboardDataRequestGlobal;
    int start = a[2]=="near" ? -5 : std::atoi(a[3].c_str());
    return js.id(SteamUserStats()->DownloadLeaderboardEntries(
        std::strtoull(a[1].c_str(), nullptr, 10), scope, start, start + 10));
  }
  if (op == "submit") {
    int32 ship = std::atoi(a[3].c_str());
    return js.id(SteamUserStats()->UploadLeaderboardScore(
        std::strtoull(a[1].c_str(), nullptr, 10), k_ELeaderboardUploadScoreMethodKeepBest,
        std::atoi(a[2].c_str()), &ship, 1));
  }
  if (op == "status") return js.identity();
  if (op == "poll") return js.poll();
  if (op == "shutdown") {
    closeSockets(); SteamAPI_Shutdown(); active = false; return js.flag(true);
  }
  return js.flag(false);
}
}
NAPI_MODULE_INIT() {
  Value fn;
  napi_create_function(env, "invoke", NAPI_AUTO_LENGTH, invoke, nullptr, &fn);
  return fn;
}
