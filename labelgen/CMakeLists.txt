cmake_minimum_required(VERSION 3.10)
project(bakelabel C)

set(CMAKE_C_STANDARD 11)

set(CORE_SOURCES
    core/src/common.c
    core/src/json.c
    core/src/label.c
    core/src/fonts.c
    core/src/barcode.c
    core/src/render.c
    core/src/device.c
    core/src/print.c
    core/src/layout.c
    core/third_party/qrcodegen.c)

add_library(bakelabel_core STATIC ${CORE_SOURCES})
target_include_directories(bakelabel_core PUBLIC
    core/include
    core/third_party)

if(WIN32)
    target_link_libraries(bakelabel_core PUBLIC winspool)
endif()

add_executable(bakelabel core/src/cli.c)
target_link_libraries(bakelabel bakelabel_core m)
