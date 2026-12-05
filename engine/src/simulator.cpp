#include "simulator.hpp"

#include <cstdio>
#include <limits>
#include <random>
#include <stdexcept>
#include <utility>

namespace netsim {

// ---------------------------------------------------------------- binary min-heap

void MinHeap::heapify(int i) {
    int n = size();
    int smallest = i;
    int left = 2 * i + 1;
    int right = 2 * i + 2;

    if (left < n && heap_[left].dist < heap_[smallest].dist) smallest = left;
    if (right < n && heap_[right].dist < heap_[smallest].dist) smallest = right;
    if (smallest != i) {
        std::swap(heap_[i], heap_[smallest]);
        heapify(smallest);
    }
}

MinHeap::Entry MinHeap::extractMin() {
    Entry root = heap_[0];
    heap_[0] = heap_.back();
    heap_.pop_back();
    if (!heap_.empty()) heapify(0);
    return root;
}

void MinHeap::insert(int dist, int node) {
    heap_.push_back({dist, node});
    int i = size() - 1;
    while (i != 0 && heap_[(i - 1) / 2].dist > heap_[i].dist) {
        std::swap(heap_[i], heap_[(i - 1) / 2]);
        i = (i - 1) / 2;
    }
}

// ---------------------------------------------------------------- Dijkstra

std::vector<Route> dijkstra(const std::vector<std::vector<int>>& latency, int source) {
    const int n = static_cast<int>(latency.size());
    const int INF = std::numeric_limits<int>::max();
    std::vector<int> dist(n, INF), pred(n, -1);
    std::vector<bool> visited(n, false);
    MinHeap heap;

    dist[source] = 0;
    heap.insert(0, source);
    while (!heap.empty()) {
        MinHeap::Entry e = heap.extractMin();
        int u = e.node;
        if (visited[u] || e.dist > dist[u]) continue;  // stale copy
        visited[u] = true;
        for (int v = 0; v < n; ++v) {
            int w = latency[u][v];
            if (!visited[v] && w > 0 && dist[u] + w < dist[v]) {
                dist[v] = dist[u] + w;
                pred[v] = u;
                heap.insert(dist[v], v);
            }
        }
    }

    std::vector<Route> routes(n);
    for (int dest = 0; dest < n; ++dest) {
        if (dist[dest] == INF) continue;
        routes[dest].latencyMs = dist[dest];
        for (int v = dest; v != -1; v = pred[v]) routes[dest].path.insert(routes[dest].path.begin(), v + 1);
    }
    return routes;
}

// ---------------------------------------------------------------- Simulator

static void checkNodeCount(int nodeCount) {
    if (nodeCount < MIN_NODES || nodeCount > MAX_NODES)
        throw std::invalid_argument("nodeCount must be between " + std::to_string(MIN_NODES) + " and " +
                                    std::to_string(MAX_NODES));
}

Simulator::Simulator(int nodeCount, std::uint32_t seed) : nodeCount_(nodeCount) {
    checkNodeCount(nodeCount);
    reset(seed);
}

Simulator::Simulator(int nodeCount, const std::vector<Link>& links) : nodeCount_(nodeCount) {
    checkNodeCount(nodeCount);
    setLinks(links);
    metrics_.nodeTraffic.assign(nodeCount_, 0);
}

void Simulator::reset(std::uint32_t seed) {
    // Full mesh, as in the original setupMeshTopology(). Raw mt19937 output is specified by the
    // standard (distributions are not), so the same seed gives the same topology natively and in WASM.
    std::mt19937 rng(seed);
    std::vector<Link> links;
    for (int i = 1; i <= nodeCount_; ++i)
        for (int j = i + 1; j <= nodeCount_; ++j) links.push_back({i, j, static_cast<int>(rng() % 100) + 1});
    setLinks(links);
    packetQueue_ = {};
    nextSeq_ = 0;
    metrics_ = Metrics{};
    metrics_.nodeTraffic.assign(nodeCount_, 0);
}

void Simulator::setLinks(const std::vector<Link>& links) {
    latency_.assign(nodeCount_, std::vector<int>(nodeCount_, 0));
    for (const Link& l : links) {
        if (l.a < 1 || l.a > nodeCount_ || l.b < 1 || l.b > nodeCount_ || l.a == l.b || l.latencyMs <= 0)
            throw std::invalid_argument("invalid link");
        latency_[l.a - 1][l.b - 1] = latency_[l.b - 1][l.a - 1] = l.latencyMs;
    }
    computeRoutingTable();
}

void Simulator::computeRoutingTable() {
    routing_.clear();
    for (int src = 0; src < nodeCount_; ++src) routing_.push_back(dijkstra(latency_, src));
}

std::vector<Link> Simulator::links() const {
    std::vector<Link> out;
    for (int i = 0; i < nodeCount_; ++i)
        for (int j = i + 1; j < nodeCount_; ++j)
            if (latency_[i][j] > 0) out.push_back({i + 1, j + 1, latency_[i][j]});
    return out;
}

const Route& Simulator::route(int source, int destination) const {
    if (source < 1 || source > nodeCount_ || destination < 1 || destination > nodeCount_)
        throw std::out_of_range("node out of range");
    return routing_[source - 1][destination - 1];
}

std::string Simulator::enqueue(int source, int destination, int sizeKb) {
    const std::string range = " (1-" + std::to_string(nodeCount_) + ")";
    if (source < 1 || source > nodeCount_) return "source node out of range" + range;
    if (destination < 1 || destination > nodeCount_) return "destination node out of range" + range;
    if (source == destination) return "source and destination must differ";
    if (sizeKb <= 0) return "sizeKb must be positive";
    const Route& r = route(source, destination);
    if (r.latencyMs == NO_ROUTE)
        return "no route from node " + std::to_string(source) + " to node " + std::to_string(destination);
    if (static_cast<int>(packetQueue_.size()) >= MAX_QUEUE_SIZE)
        return "queue full (MAX_QUEUE_SIZE = " + std::to_string(MAX_QUEUE_SIZE) + ")";
    packetQueue_.push({source, destination, sizeKb, r.latencyMs, nextSeq_++});
    return "";
}

std::vector<Packet> Simulator::queue() const {
    auto copy = packetQueue_;
    std::vector<Packet> out;
    for (; !copy.empty(); copy.pop()) out.push_back(copy.top());
    return out;
}

std::vector<Packet> Simulator::run() {
    std::vector<Packet> processed;
    for (; !packetQueue_.empty(); packetQueue_.pop()) {
        const Packet& p = packetQueue_.top();
        processed.push_back(p);
        metrics_.totalPackets++;
        metrics_.totalLatencyMs += p.latencyMs;
        metrics_.nodeTraffic[p.source - 1]++;
        metrics_.nodeTraffic[p.destination - 1]++;
    }
    return processed;
}

// ---------------------------------------------------------------- JSON

static std::string jsonString(const std::string& s) {
    std::string out = "\"";
    for (char c : s) {
        if (c == '"' || c == '\\') out += '\\';
        out += c;
    }
    return out + "\"";
}

static std::string packetJson(const Packet& p) {
    return "{\"source\":" + std::to_string(p.source) + ",\"destination\":" + std::to_string(p.destination) +
           ",\"sizeKb\":" + std::to_string(p.sizeKb) + ",\"latencyMs\":" + std::to_string(p.latencyMs) + "}";
}

template <class T, class F>
static std::string jsonArray(const std::vector<T>& items, F toJson) {
    std::string out = "[";
    for (size_t i = 0; i < items.size(); ++i) out += (i ? "," : "") + toJson(items[i]);
    return out + "]";
}

std::string Simulator::topologyJson() const {
    return "{\"nodeCount\":" + std::to_string(nodeCount_) + ",\"links\":" +
           jsonArray(links(), [](const Link& l) {
               return "{\"a\":" + std::to_string(l.a) + ",\"b\":" + std::to_string(l.b) +
                      ",\"latencyMs\":" + std::to_string(l.latencyMs) + "}";
           }) +
           "}";
}

std::string Simulator::routingTableJson() const {
    std::string out = "[";
    for (int s = 1; s <= nodeCount_; ++s)
        for (int d = 1; d <= nodeCount_; ++d) {
            const Route& r = route(s, d);
            if (out.size() > 1) out += ",";
            out += "{\"source\":" + std::to_string(s) + ",\"destination\":" + std::to_string(d) +
                   ",\"latencyMs\":" + std::to_string(r.latencyMs) + ",\"path\":" +
                   jsonArray(r.path, [](int n) { return std::to_string(n); }) + "}";
        }
    return out + "]";
}

std::string Simulator::enqueueJson(int source, int destination, int sizeKb) {
    std::string error = enqueue(source, destination, sizeKb);
    return error.empty() ? "{\"ok\":true}" : "{\"ok\":false,\"error\":" + jsonString(error) + "}";
}

std::string Simulator::queueJson() const { return jsonArray(queue(), packetJson); }

std::string Simulator::runJson() {
    std::string processed = jsonArray(run(), packetJson);
    char avg[32];
    std::snprintf(avg, sizeof avg, "%.2f", metrics_.averageLatencyMs());
    return "{\"processed\":" + processed + ",\"metrics\":{\"totalPackets\":" + std::to_string(metrics_.totalPackets) +
           ",\"averageLatencyMs\":" + avg + ",\"nodeTraffic\":" +
           jsonArray(metrics_.nodeTraffic, [](int n) { return std::to_string(n); }) + "}}";
}

}  // namespace netsim
