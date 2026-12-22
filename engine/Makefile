CXX := clang++
CXXFLAGS := -std=c++20 -O3 -march=native -ffast-math -Wall -Wextra -pthread
LDFLAGS := -pthread -lz

SRC := src/main.cpp src/generators.cpp src/renderer.cpp src/sdf_renderer.cpp
HDR := src/math.hpp src/json.hpp src/png_writer.hpp src/scene.hpp src/geometry.hpp src/renderer.hpp src/sdf_renderer.hpp
TARGET := bin/ray-render

ORG_SRC := src/organism_main.cpp src/organism_renderer.cpp
ORG_HDR := src/math.hpp src/json.hpp src/png_reader.hpp src/png_writer.hpp src/organism_renderer.hpp
ORG_TARGET := bin/ray-organism

all: $(TARGET) $(ORG_TARGET)

$(TARGET): $(SRC) $(HDR)
	@mkdir -p bin
	$(CXX) $(CXXFLAGS) $(SRC) -o $(TARGET) $(LDFLAGS)

$(ORG_TARGET): $(ORG_SRC) $(ORG_HDR)
	@mkdir -p bin
	$(CXX) $(CXXFLAGS) $(ORG_SRC) -o $(ORG_TARGET) $(LDFLAGS)

clean:
	rm -rf bin

.PHONY: all clean
