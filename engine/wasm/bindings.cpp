// Embind surface: exactly the Engine API in docs/ARCHITECTURE.md (methods return JSON strings).
#include <emscripten/bind.h>

#include "simulator.hpp"

using netsim::Simulator;

EMSCRIPTEN_BINDINGS(netsim) {
    emscripten::class_<Simulator>("Simulator")
        .constructor<int, std::uint32_t>()
        .function("topologyJson", &Simulator::topologyJson)
        .function("routingTableJson", &Simulator::routingTableJson)
        .function("enqueue", &Simulator::enqueueJson)
        .function("queueJson", &Simulator::queueJson)
        .function("runJson", &Simulator::runJson)
        .function("reset", &Simulator::reset);
}
