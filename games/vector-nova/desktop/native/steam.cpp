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
