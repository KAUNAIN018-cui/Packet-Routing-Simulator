// Network Packet Simulation engine.
// Mesh topology as an adjacency matrix, Dijkstra over a hand-written binary min-heap,
// a routing table with full paths, a latency-ordered packet queue, and routing metrics.
// Nodes are 1-indexed in the public API, as in the original console project.
#pragma once

#include <cstdint>
#include <queue>
#include <string>
#include <vector>

namespace netsim {

constexpr int MIN_NODES = 2;
constexpr int MAX_NODES = 10;
constexpr int MAX_QUEUE_SIZE = 10;
constexpr int NO_ROUTE = -1;

// Hand-written binary min-heap used by Dijkstra (the original project's heapify /
// insertHeap / extractMin). Entries carry the distance they were pushed with, so a node
// whose distance later improves is simply pushed again and stale copies are skipped.
class MinHeap {
public:
    struct Entry {
        int dist;
        int node;
    };
    void insert(int dist, int node);
    Entry extractMin();  // precondition: !empty()
    bool empty() const { return heap_.empty(); }
    int size() const { return static_cast<int>(heap_.size()); }

private:
    void heapify(int i);
    std::vector<Entry> heap_;
};

struct Link {
    int a;  // 1-indexed, a < b
    int b;
    int latencyMs;
};

struct Route {
    int latencyMs = NO_ROUTE;
    std::vector<int> path;  // 1-indexed, source..destination; empty when unreachable
};

struct Packet {
    int source;
    int destination;
    int sizeKb;
    int latencyMs;
    std::uint64_t seq;  // enqueue order, breaks latency ties so ordering is portable
};

struct Metrics {
    int totalPackets = 0;
    long long totalLatencyMs = 0;
    std::vector<int> nodeTraffic;  // index i = node i+1; counts source and destination
    double averageLatencyMs() const {
        return totalPackets ? static_cast<double>(totalLatencyMs) / totalPackets : 0.0;
    }
};

// Single-source shortest paths over a latency matrix (0 = no link), 0-indexed.
// Returns one Route per destination with 1-indexed paths.
std::vector<Route> dijkstra(const std::vector<std::vector<int>>& latency, int source);

class Simulator {
public:
    // Full mesh with latencies 1..100 ms drawn from std::mt19937(seed).
    // Throws std::invalid_argument when nodeCount is outside MIN_NODES..MAX_NODES.
    Simulator(int nodeCount, std::uint32_t seed);
    // Explicit topology (used by tests for partial meshes / unreachable nodes).
    Simulator(int nodeCount, const std::vector<Link>& links);

    void reset(std::uint32_t seed);

    // Returns an empty string on success, otherwise the reason the packet was rejected.
    std::string enqueue(int source, int destination, int sizeKb);
    std::vector<Packet> run();  // drains the queue in latency order, updates metrics

    int nodeCount() const { return nodeCount_; }
    int latency(int a, int b) const { return latency_[a - 1][b - 1]; }  // 0 = no link
    std::vector<Link> links() const;
    const Route& route(int source, int destination) const;
    std::vector<Packet> queue() const;  // ascending latency
    const Metrics& metrics() const { return metrics_; }

    // JSON views matching docs/ARCHITECTURE.md (Engine API).
    std::string topologyJson() const;
    std::string routingTableJson() const;
    std::string enqueueJson(int source, int destination, int sizeKb);
    std::string queueJson() const;
    std::string runJson();

private:
    struct Later {
        bool operator()(const Packet& x, const Packet& y) const {
            return x.latencyMs != y.latencyMs ? x.latencyMs > y.latencyMs : x.seq > y.seq;
        }
    };

    void setLinks(const std::vector<Link>& links);
    void computeRoutingTable();

    int nodeCount_;
    std::vector<std::vector<int>> latency_;    // adjacency matrix, 0-indexed
    std::vector<std::vector<Route>> routing_;  // [src][dest], 0-indexed
    std::priority_queue<Packet, std::vector<Packet>, Later> packetQueue_;
    std::uint64_t nextSeq_ = 0;
    Metrics metrics_;
};

}  // namespace netsim
