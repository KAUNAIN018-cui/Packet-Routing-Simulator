// Engine unit tests. Run one test by name: engine_tests <name> (CTest registers each).
#include <algorithm>
#include <cstdio>
#include <cstring>
#include <functional>
#include <limits>
#include <random>
#include <stdexcept>
#include <string>
#include <vector>

#include "simulator.hpp"

using namespace netsim;

static int failures = 0;
#define CHECK(cond)                                                          \
    do {                                                                     \
        if (!(cond)) {                                                       \
            std::printf("%s:%d: CHECK failed: %s\n", __FILE__, __LINE__, #cond); \
            ++failures;                                                      \
        }                                                                    \
    } while (0)

// Random partial mesh: each pair linked with probability p.
static std::vector<Link> randomLinks(int n, std::mt19937& rng, double p) {
    std::vector<Link> links;
    for (int i = 1; i <= n; ++i)
        for (int j = i + 1; j <= n; ++j)
            if ((rng() % 1000) < p * 1000) links.push_back({i, j, static_cast<int>(rng() % 100) + 1});
    return links;
}

// Brute force: cheapest simple path by trying every one (exponential, fine for n <= 7).
static int bruteForce(const Simulator& sim, int src, int dest) {
    int n = sim.nodeCount(), best = NO_ROUTE;
    std::vector<bool> seen(n + 1, false);
    std::function<void(int, int)> dfs = [&](int u, int cost) {
        if (u == dest) {
            if (best == NO_ROUTE || cost < best) best = cost;
            return;
        }
        seen[u] = true;
        for (int v = 1; v <= n; ++v)
            if (!seen[v] && sim.latency(u, v) > 0) dfs(v, cost + sim.latency(u, v));
        seen[u] = false;
    };
    dfs(src, 0);
    return best;
}

static void testHeap() {
    MinHeap h;
    CHECK(h.empty());
    std::mt19937 rng(7);
    std::vector<int> values;
    for (int i = 0; i < 200; ++i) {
        int v = static_cast<int>(rng() % 1000);
        values.push_back(v);
        h.insert(v, i);
    }
    CHECK(h.size() == 200);
    std::sort(values.begin(), values.end());
    for (int v : values) CHECK(h.extractMin().dist == v);
    CHECK(h.empty());

    h.insert(5, 1);
    h.insert(5, 2);  // duplicate keys allowed
    h.insert(1, 3);
    CHECK(h.extractMin().node == 3);
    CHECK(h.extractMin().dist == 5);
    CHECK(h.extractMin().dist == 5);
    CHECK(h.empty());
}

static void testDijkstraVsBruteForce() {
    std::mt19937 rng(12345);
    for (int trial = 0; trial < 300; ++trial) {
        int n = 2 + static_cast<int>(rng() % 6);  // 2..7
        Simulator sim(n, randomLinks(n, rng, trial % 2 ? 0.5 : 0.9));
        for (int s = 1; s <= n; ++s)
            for (int d = 1; d <= n; ++d) CHECK(sim.route(s, d).latencyMs == bruteForce(sim, s, d));
    }
    // Seeded full meshes too, up to the maximum size.
    for (std::uint32_t seed = 0; seed < 20; ++seed) {
        Simulator sim(7, seed);
        for (int s = 1; s <= 7; ++s)
            for (int d = 1; d <= 7; ++d) CHECK(sim.route(s, d).latencyMs == bruteForce(sim, s, d));
    }
}

static void testPaths() {
    std::mt19937 rng(99);
    for (int trial = 0; trial < 200; ++trial) {
        int n = 2 + static_cast<int>(rng() % 9);  // 2..10
        Simulator sim(n, randomLinks(n, rng, 0.6));
        for (int s = 1; s <= n; ++s)
            for (int d = 1; d <= n; ++d) {
                const Route& r = sim.route(s, d);
                if (r.latencyMs == NO_ROUTE) {
                    CHECK(r.path.empty());
                    continue;
                }
                CHECK(!r.path.empty() && r.path.front() == s && r.path.back() == d);
                int sum = 0;
                for (size_t i = 1; i < r.path.size(); ++i) {
                    int w = sim.latency(r.path[i - 1], r.path[i]);
                    CHECK(w > 0);
                    sum += w;
                }
                CHECK(sum == r.latencyMs);
            }
    }
    // Indirect route beats the direct link: 1-2 costs 50, 1-3-2 costs 20.
    Simulator sim(3, std::vector<Link>{{1, 2, 50}, {1, 3, 10}, {2, 3, 10}});
    CHECK(sim.route(1, 2).latencyMs == 20);
    CHECK((sim.route(1, 2).path == std::vector<int>{1, 3, 2}));
    CHECK((sim.route(1, 1).path == std::vector<int>{1}) && sim.route(1, 1).latencyMs == 0);
}

static void testEnqueueValidation() {
    Simulator sim(4, std::vector<Link>{{1, 2, 10}, {2, 3, 10}});  // node 4 isolated
    CHECK(sim.enqueue(0, 2, 10).find("source node out of range") == 0);
    CHECK(sim.enqueue(5, 2, 10).find("source node out of range") == 0);
    CHECK(sim.enqueue(1, 0, 10).find("destination node out of range") == 0);
    CHECK(sim.enqueue(1, 99, 10).find("destination node out of range") == 0);
    CHECK(sim.enqueue(2, 2, 10) == "source and destination must differ");
    CHECK(sim.enqueue(1, 2, 0) == "sizeKb must be positive");
    CHECK(sim.enqueue(1, 2, -5) == "sizeKb must be positive");
    CHECK(sim.enqueue(1, 4, 10) == "no route from node 1 to node 4");
    CHECK(sim.queue().empty());
    for (int i = 0; i < MAX_QUEUE_SIZE; ++i) CHECK(sim.enqueue(1, 3, 1).empty());
    CHECK(sim.enqueue(1, 3, 1) == "queue full (MAX_QUEUE_SIZE = 10)");
    CHECK(static_cast<int>(sim.queue().size()) == MAX_QUEUE_SIZE);
    sim.run();
    CHECK(sim.enqueue(1, 3, 1).empty());  // room again after draining

    bool threw = false;
    try {
        Simulator bad(MAX_NODES + 1, 1u);
    } catch (const std::invalid_argument&) {
        threw = true;
    }
    CHECK(threw);
    threw = false;
    try {
        Simulator bad(1, 1u);
    } catch (const std::invalid_argument&) {
        threw = true;
    }
    CHECK(threw);
}

static void testQueueOrder() {
    Simulator sim(4, std::vector<Link>{{1, 2, 30}, {1, 3, 10}, {1, 4, 20}});
    CHECK(sim.enqueue(1, 2, 1).empty());  // 30
    CHECK(sim.enqueue(1, 3, 2).empty());  // 10
    CHECK(sim.enqueue(1, 4, 3).empty());  // 20
    CHECK(sim.enqueue(3, 1, 4).empty());  // 10, ties with the second packet: enqueue order wins
    auto q = sim.queue();
    CHECK(q.size() == 4);
    std::vector<int> sizes;
    for (auto& p : q) sizes.push_back(p.sizeKb);
    CHECK((sizes == std::vector<int>{2, 4, 3, 1}));
    CHECK(sim.queue().size() == 4);  // viewing does not drain
    auto processed = sim.run();
    CHECK(processed.size() == 4);
    for (size_t i = 0; i < processed.size(); ++i) CHECK(processed[i].sizeKb == sizes[i]);
    CHECK(sim.queue().empty());
}

static void testMetrics() {
    Simulator sim(3, std::vector<Link>{{1, 2, 10}, {2, 3, 11}});
    CHECK(sim.metrics().averageLatencyMs() == 0.0);
    CHECK(sim.enqueue(1, 2, 5).empty());  // 10
    CHECK(sim.enqueue(2, 3, 5).empty());  // 11
    sim.run();
    CHECK(sim.metrics().totalPackets == 2);
    CHECK(sim.metrics().averageLatencyMs() == 10.5);  // integer division would give 10
    CHECK((sim.metrics().nodeTraffic == std::vector<int>{1, 2, 1}));
    CHECK(sim.enqueue(1, 3, 5).empty());  // 21, metrics accumulate across runs
    sim.run();
    CHECK(sim.metrics().totalPackets == 3);
    CHECK(sim.metrics().totalLatencyMs == 42);
    CHECK((sim.metrics().nodeTraffic == std::vector<int>{2, 2, 2}));

    Simulator seeded(3, 1u);
    CHECK(seeded.enqueue(1, 2, 5).empty());
    seeded.run();
    seeded.reset(2);
    CHECK(seeded.metrics().totalPackets == 0 && seeded.queue().empty());
    CHECK((seeded.metrics().nodeTraffic == std::vector<int>{0, 0, 0}));
}

static void testDeterminism() {
    for (std::uint32_t seed : {0u, 1u, 42u, 4294967295u}) {
        Simulator a(10, seed), b(10, seed);
        CHECK(a.topologyJson() == b.topologyJson());
        CHECK(a.routingTableJson() == b.routingTableJson());
        CHECK(a.links().size() == 45);  // full mesh
        for (const Link& l : a.links()) CHECK(l.latencyMs >= 1 && l.latencyMs <= 100);
        a.reset(seed + 1);
        CHECK(a.topologyJson() != b.topologyJson());
        a.reset(seed);
        CHECK(a.topologyJson() == b.topologyJson());
    }
    // Pinned value: mt19937 output is fixed by the standard, so this must hold on every platform
    // (including WASM). Default-seeded mt19937's first output is 3499211612 -> 3499211612 % 100 + 1.
    CHECK(Simulator(2, 5489u).latency(1, 2) == 13);
}

static void testJson() {
    Simulator sim(3, std::vector<Link>{{1, 2, 10}, {2, 3, 11}});
    CHECK(sim.topologyJson() ==
          R"({"nodeCount":3,"links":[{"a":1,"b":2,"latencyMs":10},{"a":2,"b":3,"latencyMs":11}]})");
    std::string rt = sim.routingTableJson();
    CHECK(rt.find(R"({"source":1,"destination":3,"latencyMs":21,"path":[1,2,3]})") != std::string::npos);
    Simulator split(3, std::vector<Link>{{1, 2, 10}});
    CHECK(split.routingTableJson().find(R"({"source":1,"destination":3,"latencyMs":-1,"path":[]})") !=
          std::string::npos);
    CHECK(sim.enqueueJson(1, 3, 64) == R"({"ok":true})");
    CHECK(sim.enqueueJson(1, 1, 64) == R"({"ok":false,"error":"source and destination must differ"})");
    CHECK(sim.enqueueJson(2, 1, 8) == R"({"ok":true})");
    CHECK(sim.queueJson() ==
          R"([{"source":2,"destination":1,"sizeKb":8,"latencyMs":10},{"source":1,"destination":3,"sizeKb":64,"latencyMs":21}])");
    CHECK(sim.runJson() ==
          R"({"processed":[{"source":2,"destination":1,"sizeKb":8,"latencyMs":10},{"source":1,"destination":3,"sizeKb":64,"latencyMs":21}],"metrics":{"totalPackets":2,"averageLatencyMs":15.50,"nodeTraffic":[2,1,1]}})");
    CHECK(sim.runJson() ==
          R"({"processed":[],"metrics":{"totalPackets":2,"averageLatencyMs":15.50,"nodeTraffic":[2,1,1]}})");
}

int main(int argc, char** argv) {
    struct {
        const char* name;
        void (*fn)();
    } tests[] = {{"heap", testHeap},
                 {"dijkstra_vs_brute_force", testDijkstraVsBruteForce},
                 {"paths", testPaths},
                 {"enqueue_validation", testEnqueueValidation},
                 {"queue_order", testQueueOrder},
                 {"metrics", testMetrics},
                 {"determinism", testDeterminism},
                 {"json", testJson}};
    int ran = 0;
    for (auto& t : tests)
        if (argc < 2 || std::strcmp(argv[1], t.name) == 0) {
            t.fn();
            ++ran;
            std::printf("%s: %s\n", t.name, failures ? "FAIL" : "ok");
        }
    if (ran == 0) {
        std::printf("unknown test: %s\n", argv[1]);
        return 2;
    }
    return failures ? 1 : 0;
}
