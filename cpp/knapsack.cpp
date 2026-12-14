/**
 * ============================================================================
 * ALGORITHM 3: DYNAMIC PROGRAMMING - 0/1 KNAPSACK
 * Purpose: Maximize potential parking revenue from candidate parking requests
 *          without exceeding available planning capacity (in slot-hours).
 *          (Planning & simulation module; does not cancel confirmed slots.)
 *
 * PSEUDOCODE:
 *   KNAPSACK_01(requests, n, W):
 *     Create table DP[0..n][0..W] initialized to 0
 *     for i = 1 to n:
 *       weight = requests[i-1].required_capacity
 *       rev    = requests[i-1].expected_revenue
 *       for w = 0 to W:
 *         if weight <= w:
 *           DP[i][w] = max(DP[i-1][w], rev + DP[i-1][w - weight])
 *         else:
 *           DP[i][w] = DP[i-1][w]
 *
 *     // Backtrack to find selected requests
 *     w = W
 *     for i = n down to 1:
 *       if DP[i][w] != DP[i-1][w]:
 *         mark requests[i-1] as selected
 *         w = w - requests[i-1].required_capacity
 *     return DP[n][W], selected_requests
 *
 * COMPLEXITY ANALYSIS:
 *   Time Complexity:  O(n * W), where n = number of requests, W = capacity.
 *   Space Complexity: O(n * W) for the full 2D DP memoization table.
 * ============================================================================
 */

#include "common.h"

struct CandidateRequest {
    std::string requestId;
    std::string vehicleId;
    std::string vehicleType;
    int expectedDuration = 1;
    double expectedRevenue = 0.0;
    int requiredCapacity = 1; // weight in slot-hours
};

int main() {
    try {
        std::string inputStr = spm::readStdinAll();
        if (inputStr.empty()) {
            std::cout << "{\"success\":false,\"error\":\"Empty input\"}\n";
            return 1;
        }

        spm::JsonValue root = spm::JsonParser(inputStr).parse();
        int W = root.get("capacity").asInt(0);
        const spm::JsonValue& reqArr = root.get("requests");

        if (W < 0) {
            std::cout << "{\"success\":false,\"error\":\"Capacity must be non-negative\"}\n";
            return 1;
        }
        if (W > 500) {
            std::cout << "{\"success\":false,\"error\":\"Planning capacity capped at 500 slot-hours for DP table construction\"}\n";
            return 1;
        }
        if (!reqArr.isArray()) {
            std::cout << "{\"success\":false,\"error\":\"Expected 'requests' array\"}\n";
            return 1;
        }

        std::vector<CandidateRequest> items;
        items.reserve(reqArr.arrVal.size());
        for (size_t i = 0; i < reqArr.arrVal.size(); ++i) {
            const auto& r = reqArr.arrVal[i];
            CandidateRequest cr;
            cr.requestId = r.has("request_id") ? r.get("request_id").asString() : ("REQ-" + std::to_string(i + 1));
            cr.vehicleId = r.has("vehicle_id") ? r.get("vehicle_id").asString() : ("VEH-" + std::to_string(i + 1));
            cr.vehicleType = spm::normalizeType(r.get("vehicle_type").asString("Car"));
            cr.expectedDuration = std::max(1, r.get("expected_duration").asInt(1));
            cr.expectedRevenue = std::max(0.0, r.get("expected_revenue").asDouble(0.0));
            // Use required_capacity if provided, else expected_duration
            int cap = r.has("required_capacity") ? r.get("required_capacity").asInt(cr.expectedDuration) : cr.expectedDuration;
            cr.requiredCapacity = std::max(1, cap);
            items.push_back(cr);
        }

        int n = static_cast<int>(items.size());
        auto tStart = std::chrono::high_resolution_clock::now();

        // Build (n + 1) x (W + 1) DP table
        std::vector<std::vector<double>> dp(n + 1, std::vector<double>(W + 1, 0.0));

        for (int i = 1; i <= n; ++i) {
            int weight = items[i - 1].requiredCapacity;
            double value = items[i - 1].expectedRevenue;
            for (int w = 0; w <= W; ++w) {
                if (weight <= w) {
                    dp[i][w] = std::max(dp[i - 1][w], value + dp[i - 1][w - weight]);
                } else {
                    dp[i][w] = dp[i - 1][w];
                }
            }
        }

        // Reconstruct selected requests by backtracking the DP table
        std::vector<CandidateRequest> selected;
        int remainingW = W;
        int usedCapacity = 0;
        for (int i = n; i >= 1; --i) {
            if (std::abs(dp[i][remainingW] - dp[i - 1][remainingW]) > 1e-6) {
                selected.push_back(items[i - 1]);
                remainingW -= items[i - 1].requiredCapacity;
                usedCapacity += items[i - 1].requiredCapacity;
            }
        }
        std::reverse(selected.begin(), selected.end());

        auto tEnd = std::chrono::high_resolution_clock::now();
        double execMs = std::chrono::duration<double, std::milli>(tEnd - tStart).count();

        std::cout << "{";
        std::cout << "\"success\":true,";
        std::cout << "\"algorithm\":\"0/1 Knapsack (Dynamic Programming)\",";
        std::cout << "\"num_requests\":" << n << ",";
        std::cout << "\"capacity\":" << W << ",";
        std::cout << "\"used_capacity\":" << usedCapacity << ",";
        std::cout << "\"max_revenue\":" << std::fixed << std::setprecision(2) << dp[n][W] << ",";
        std::cout << "\"execution_time_ms\":" << std::fixed << std::setprecision(4) << execMs << ",";
        std::cout << "\"time_complexity\":\"O(nW)\",";
        std::cout << "\"space_complexity\":\"O(nW)\",";

        std::cout << "\"selected_requests\":[";
        for (size_t i = 0; i < selected.size(); ++i) {
            if (i > 0) std::cout << ",";
            const auto& s = selected[i];
            std::cout << "{"
                      << "\"request_id\":" << spm::jsonEscape(s.requestId) << ","
                      << "\"vehicle_id\":" << spm::jsonEscape(s.vehicleId) << ","
                      << "\"vehicle_type\":" << spm::jsonEscape(s.vehicleType) << ","
                      << "\"expected_duration\":" << s.expectedDuration << ","
                      << "\"required_capacity\":" << s.requiredCapacity << ","
                      << "\"expected_revenue\":" << std::fixed << std::setprecision(2) << s.expectedRevenue
                      << "}";
        }
        std::cout << "],";

        // Emit DP table (if W <= 60 emit full columns; if larger, still emit full up to 500 or compact)
        std::cout << "\"dp_table\":[";
        for (int i = 0; i <= n; ++i) {
            if (i > 0) std::cout << ",";
            std::cout << "[";
            for (int w = 0; w <= W; ++w) {
                if (w > 0) std::cout << ",";
                if (std::floor(dp[i][w]) == dp[i][w]) {
                    std::cout << static_cast<long long>(dp[i][w]);
                } else {
                    std::cout << std::fixed << std::setprecision(2) << dp[i][w];
                }
            }
            std::cout << "]";
        }
        std::cout << "]";

        std::cout << "}\n";
        return 0;
    } catch (const std::exception& ex) {
        std::cout << "{\"success\":false,\"error\":" << spm::jsonEscape(ex.what()) << "}\n";
        return 1;
    }
}
