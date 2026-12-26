{
  "targets": [{
    "target_name": "vn_steam",
    "sources": ["steam.cpp"],
    "include_dirs": ["<!(node -p \"process.env.STEAMWORKS_SDK + '/public'\")"],
    "libraries": ["<!(node -p \"process.env.STEAMWORKS_SDK + '/redistributable_bin/win64/steam_api64.lib'\")"],
    "defines": ["NAPI_VERSION=8"],
    "msvs_settings": { "VCCLCompilerTool": { "AdditionalOptions": ["/std:c++17"] } }
  }]
}
