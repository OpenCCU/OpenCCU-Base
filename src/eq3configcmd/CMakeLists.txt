add_executable(eq3configcmd eq3configcmd.cpp)
target_compile_features(eq3configcmd PRIVATE cxx_std_11)
target_compile_definitions(eq3configcmd PRIVATE _TIME_BITS=64 _FILE_OFFSET_BITS=64)
target_include_directories(eq3configcmd PRIVATE "${CMAKE_SOURCE_DIR}/src/libeq3config")
target_link_libraries(eq3configcmd PRIVATE eq3config pthread crypto rt)
openccu_version_header(eq3configcmd eq3configcmd EQ3CONFIGCMD_VERSION)
openccu_stage_target(eq3configcmd bin)

if(BUILD_TESTING AND UNIX AND NOT CMAKE_CROSSCOMPILING)
  add_test(NAME eq3configcmd-updater
    COMMAND sh "${CMAKE_SOURCE_DIR}/tests/test-eq3configcmd-updater.sh" "$<TARGET_FILE:eq3configcmd>")
  add_test(NAME eq3configcmd-gateway
    COMMAND sh "${CMAKE_SOURCE_DIR}/tests/test-eq3configcmd-gateway.sh"
      "$<TARGET_FILE:eq3configcmd>" "${CMAKE_CXX_COMPILER}"
      "${CMAKE_SOURCE_DIR}/src/libLanDeviceUtils/include" "$<TARGET_FILE:LanDeviceUtils>")
endif()
