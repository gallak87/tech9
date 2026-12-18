// Node-API, main process only. Steam IDs and API call handles stay decimal
// strings across the JS boundary. All calls and dispatch run on one thread.
#include <node_api.h>
#include <steam/steam_api.h>
#include <string>
#include <cstdlib>

namespace {
bool active = false;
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
  Value complete(HSteamPipe pipe, SteamAPICallCompleted_t *call) {
    switch (call->m_iCallback) {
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
    SteamAPI_Shutdown(); active = false; return js.flag(true);
  }
  return js.flag(false);
}
}
NAPI_MODULE_INIT() {
  Value fn;
  napi_create_function(env, "invoke", NAPI_AUTO_LENGTH, invoke, nullptr, &fn);
  return fn;
}
