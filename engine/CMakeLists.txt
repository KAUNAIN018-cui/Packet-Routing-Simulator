cmake_minimum_required(VERSION 3.16)
project(NetworkPacketSimulation CXX)

set(CMAKE_CXX_STANDARD 17)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
if(NOT CMAKE_BUILD_TYPE AND NOT CMAKE_CONFIGURATION_TYPES)
  set(CMAKE_BUILD_TYPE Release)
endif()
if(MSVC)
  add_compile_options(/W4)
else()
  add_compile_options(-Wall -Wextra -Wpedantic)
endif()

add_library(netsim src/simulator.cpp)
target_include_directories(netsim PUBLIC src)

add_executable(netsim_cli cli/main.cpp)
target_link_libraries(netsim_cli PRIVATE netsim)
set_target_properties(netsim_cli PROPERTIES OUTPUT_NAME netsim)

enable_testing()
add_executable(engine_tests tests/engine_tests.cpp)
target_link_libraries(engine_tests PRIVATE netsim)
foreach(t heap dijkstra_vs_brute_force paths enqueue_validation queue_order metrics determinism json)
  add_test(NAME ${t} COMMAND engine_tests ${t})
endforeach()
# CLI smoke test: enqueue one packet, run, exit.
add_test(NAME cli_smoke COMMAND ${CMAKE_COMMAND} -DCLI=$<TARGET_FILE:netsim_cli>
         -P ${CMAKE_CURRENT_SOURCE_DIR}/tests/cli_smoke.cmake)
