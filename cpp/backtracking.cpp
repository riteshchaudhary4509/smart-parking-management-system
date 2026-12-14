/**
 * ============================================================================
 * ALGORITHM 4: BACKTRACKING - CONSTRAINT-BASED PARKING SLOT ASSIGNMENT
 * Purpose: Find valid slot assignments for multiple incoming vehicles under
 *          strict compatibility, occupancy, reservation, and distance constraints.
 *          Explicitly explores candidate assignments recursively and backtracks
 *          whenever a constraint violation or dead-end occurs.
 *
 * PSEUDOCODE:
 *   BACKTRACK_ASSIGN(vehicle_idx, vehicles, slots, used, current_assign):
 *     if vehicle_idx == len(vehicles):
 *       record valid solution
 *       return TRUE
 *
 *     v = vehicles[vehicle_idx]
 *     for s = 0 to len(slots) - 1:
 *       if VIOLATES_CONSTRAINTS(v, slots[s], used[s]):
 *         log CONFLICT and continue
 *
 *       // Choose slot s for vehicle_idx
 *       used[s] = TRUE
 *       current_assign[vehicle_idx] = s
 *       log ASSIGN
 *
 *       if BACKTRACK_ASSIGN(vehicle_idx + 1, ...):
 *         // Continue exploring up to max_solutions or return
 *
 *       // Undo choice (Backtrack)
 *       used[s] = FALSE
 *       current_assign[vehicle_idx] = -1
 *       log BACKTRACK
 *
 * COMPLEXITY ANALYSIS:
 *   Time Complexity:  O(S^V) in the worst case, where S is the number of
 *                     slots and V is the number of vehicles to assign.
 *   Space Complexity: O(V) auxiliary recursion stack space + assignment vector.
 * ============================================================================
 */

#include "common.h"

struct VehicleReq {
    std::string vehicleId;
    std::string vehicleType;
    int maxDistance = 0; // 0 means no distance constraint
};

struct SlotInfo {
    std::string slotId;
    std::string slotType;
    int distance = 0;
    std::string status;
    bool isReserved = false;
};

struct TraceStep {
    int stepNum = 0;
    std::string action; // TRY, CONFLICT, ASSIGN, BACKTRACK, SOLUTION
    std::string vehicleId;
    std::string slotId;
    std::string detail;
};

struct AssignmentEntry {
    std::string vehicleId;
    std::string vehicleType;
    std::string slotId;
    std::string slotType;
    int distance = 0;
};

class BacktrackingSolver {
public:
    BacktrackingSolver(const std::vector<VehicleReq>& vehicles,
                       const std::vector<SlotInfo>& slots,
                       int maxSolutionsToCollect = 5,
                       int maxTraceSteps = 300)
        : vehicles_(vehicles),
          slots_(slots),
          used_(slots.size(), false),
          current_(vehicles.size(), -1),
          maxSolutions_(maxSolutionsToCollect),
          maxTraceSteps_(maxTraceSteps) {}

    void solve() {
        if (vehicles_.empty()) return;
        backtrack(0);
    }

    const std::vector<std::vector<AssignmentEntry>>& solutions() const { return solutions_; }
    const std::vector<TraceStep>& trace() const { return trace_; }
    long long backtrackCount() const { return backtracks_; }
    long long nodesVisited() const { return nodesVisited_; }

private:
    const std::vector<VehicleReq>& vehicles_;
    const std::vector<SlotInfo>& slots_;
    std::vector<bool> used_;
    std::vector<int> current_;
    std::vector<std::vector<AssignmentEntry>> solutions_;
    std::vector<TraceStep> trace_;
    int maxSolutions_;
    int maxTraceSteps_;
    long long backtracks_ = 0;
    long long nodesVisited_ = 0;
    int stepCounter_ = 0;

    void logStep(const std::string& action, const std::string& veh, const std::string& slot, const std::string& detail) {
        if (static_cast<int>(trace_.size()) >= maxTraceSteps_) return;
        TraceStep ts;
        ts.stepNum = ++stepCounter_;
        ts.action = action;
        ts.vehicleId = veh;
        ts.slotId = slot;
        ts.detail = detail;
        trace_.push_back(ts);
    }

    std::string checkConstraint(const VehicleReq& v, size_t sIdx) const {
        const auto& s = slots_[sIdx];
        if (s.isReserved || s.status == "Reserved") {
            return "Slot is Reserved";
        }
        if (s.status != "Available") {
            return "Slot is Occupied";
        }
        if (used_[sIdx]) {
            return "Slot already assigned in current branch";
        }
        if (!spm::isVehicleSlotCompatible(v.vehicleType, s.slotType)) {
            return "Incompatible slot type (" + v.vehicleType + " cannot use " + s.slotType + ")";
        }
        if (v.maxDistance > 0 && s.distance > v.maxDistance) {
            return "Exceeds max distance constraint (" + std::to_string(s.distance) + "m > " + std::to_string(v.maxDistance) + "m)";
        }
        return "";
    }

    void backtrack(size_t vIdx) {
        ++nodesVisited_;
        if (static_cast<int>(solutions_.size()) >= maxSolutions_) {
            return;
        }

        if (vIdx == vehicles_.size()) {
            std::vector<AssignmentEntry> sol;
            sol.reserve(vehicles_.size());
            for (size_t i = 0; i < vehicles_.size(); ++i) {
                const auto& s = slots_[current_[i]];
                sol.push_back({vehicles_[i].vehicleId, vehicles_[i].vehicleType, s.slotId, s.slotType, s.distance});
            }
            solutions_.push_back(std::move(sol));
            logStep("SOLUTION", "-", "-", "Valid complete assignment #" + std::to_string(solutions_.size()) + " found");
            return;
        }

        const auto& veh = vehicles_[vIdx];
        bool foundAnyCandidateAtLevel = false;

        for (size_t s = 0; s < slots_.size(); ++s) {
            if (static_cast<int>(solutions_.size()) >= maxSolutions_) break;

            std::string conflict = checkConstraint(veh, s);
            if (!conflict.empty()) {
                // Log constraint conflicts (skipping already-used/occupied silently only if trace gets noisy? No, log all up to cap)
                logStep("CONFLICT", veh.vehicleId, slots_[s].slotId, conflict);
                continue;
            }

            foundAnyCandidateAtLevel = true;
            // Assign
            used_[s] = true;
            current_[vIdx] = static_cast<int>(s);
            logStep("ASSIGN", veh.vehicleId, slots_[s].slotId,
                    "Tentatively assigned " + veh.vehicleId + " (" + veh.vehicleType + ") -> " + slots_[s].slotId);

            // Recurse for next vehicle
            backtrack(vIdx + 1);

            // Backtrack (undo assignment) so we can explore alternative combinations
            // Only count as dead-end/backtrack step when returning to explore other branches
            used_[s] = false;
            current_[vIdx] = -1;
            if (static_cast<int>(solutions_.size()) < maxSolutions_) {
                ++backtracks_;
                logStep("BACKTRACK", veh.vehicleId, slots_[s].slotId,
                        "Undid assignment of " + veh.vehicleId + " from " + slots_[s].slotId + " to explore next option");
            }
        }

        if (!foundAnyCandidateAtLevel) {
            ++backtracks_;
            logStep("DEAD_END", veh.vehicleId, "-",
                    "No valid slot available for " + veh.vehicleId + " (" + veh.vehicleType + ") in current branch; backtracking");
        }
    }
};

int main() {
    try {
        std::string inputStr = spm::readStdinAll();
        if (inputStr.empty()) {
            std::cout << "{\"success\":false,\"error\":\"Empty input\"}\n";
            return 1;
        }

        spm::JsonValue root = spm::JsonParser(inputStr).parse();
        const spm::JsonValue& vehArr = root.get("vehicles");
        const spm::JsonValue& slotArr = root.get("slots");

        if (!vehArr.isArray() || !slotArr.isArray()) {
            std::cout << "{\"success\":false,\"error\":\"Expected 'vehicles' and 'slots' arrays\"}\n";
            return 1;
        }

        std::vector<VehicleReq> vehicles;
        for (size_t i = 0; i < vehArr.arrVal.size(); ++i) {
            const auto& v = vehArr.arrVal[i];
            VehicleReq vr;
            vr.vehicleId = v.has("vehicle_id") ? v.get("vehicle_id").asString() : ("VEH-" + std::to_string(i + 1));
            vr.vehicleType = spm::normalizeType(v.get("vehicle_type").asString("Car"));
            vr.maxDistance = v.has("max_distance") ? std::max(0, v.get("max_distance").asInt(0)) : 0;
            vehicles.push_back(vr);
        }

        std::vector<SlotInfo> slots;
        for (const auto& s : slotArr.arrVal) {
            SlotInfo si;
            si.slotId = s.get("slot_id").asString();
            si.slotType = spm::normalizeType(s.get("slot_type").asString("Car"));
            si.distance = s.get("distance_from_entrance").asInt(0);
            si.status = s.get("status").asString("Available");
            si.isReserved = s.get("is_reserved").asBool(false) || (si.status == "Reserved");
            slots.push_back(si);
        }

        if (vehicles.empty()) {
            std::cout << "{\"success\":false,\"error\":\"At least one vehicle request is required\"}\n";
            return 1;
        }

        auto tStart = std::chrono::high_resolution_clock::now();
        BacktrackingSolver solver(vehicles, slots, 5, 250);
        solver.solve();
        auto tEnd = std::chrono::high_resolution_clock::now();
        double execMs = std::chrono::duration<double, std::milli>(tEnd - tStart).count();

        bool found = !solver.solutions().empty();

        std::cout << "{";
        std::cout << "\"success\":" << (found ? "true" : "false") << ",";
        std::cout << "\"algorithm\":\"Constraint-Based Slot Assignment (Backtracking)\",";
        std::cout << "\"vehicle_count\":" << vehicles.size() << ",";
        std::cout << "\"slot_count\":" << slots.size() << ",";
        std::cout << "\"solutions_found\":" << solver.solutions().size() << ",";
        std::cout << "\"nodes_visited\":" << solver.nodesVisited() << ",";
        std::cout << "\"backtrack_steps\":" << solver.backtrackCount() << ",";
        std::cout << "\"execution_time_ms\":" << std::fixed << std::setprecision(4) << execMs << ",";
        std::cout << "\"time_complexity\":\"O(S^V)\",";
        std::cout << "\"space_complexity\":\"O(V)\",";

        if (found) {
            std::cout << "\"message\":\"Valid constraint-satisfying parking assignment found.\",";
            std::cout << "\"final_assignment\":[";
            const auto& firstSol = solver.solutions()[0];
            for (size_t i = 0; i < firstSol.size(); ++i) {
                if (i > 0) std::cout << ",";
                const auto& a = firstSol[i];
                std::cout << "{"
                          << "\"vehicle_id\":" << spm::jsonEscape(a.vehicleId) << ","
                          << "\"vehicle_type\":" << spm::jsonEscape(a.vehicleType) << ","
                          << "\"slot_id\":" << spm::jsonEscape(a.slotId) << ","
                          << "\"slot_type\":" << spm::jsonEscape(a.slotType) << ","
                          << "\"distance_from_entrance\":" << a.distance
                          << "}";
            }
            std::cout << "],";
        } else {
            std::cout << "\"message\":\"No valid parking slot assignment satisfies all vehicle and slot constraints.\",";
            std::cout << "\"final_assignment\":[],";
        }

        // All valid combinations collected (up to 5)
        std::cout << "\"valid_combinations\":[";
        for (size_t sIdx = 0; sIdx < solver.solutions().size(); ++sIdx) {
            if (sIdx > 0) std::cout << ",";
            std::cout << "[";
            const auto& sol = solver.solutions()[sIdx];
            for (size_t i = 0; i < sol.size(); ++i) {
                if (i > 0) std::cout << ",";
                const auto& a = sol[i];
                std::cout << "{"
                          << "\"vehicle_id\":" << spm::jsonEscape(a.vehicleId) << ","
                          << "\"vehicle_type\":" << spm::jsonEscape(a.vehicleType) << ","
                          << "\"slot_id\":" << spm::jsonEscape(a.slotId) << ","
                          << "\"slot_type\":" << spm::jsonEscape(a.slotType) << ","
                          << "\"distance_from_entrance\":" << a.distance
                          << "}";
            }
            std::cout << "]";
        }
        std::cout << "],";

        // Step-by-step backtracking trace
        std::cout << "\"steps\":[";
        const auto& trace = solver.trace();
        for (size_t i = 0; i < trace.size(); ++i) {
            if (i > 0) std::cout << ",";
            const auto& st = trace[i];
            std::cout << "{"
                      << "\"step\":" << st.stepNum << ","
                      << "\"action\":" << spm::jsonEscape(st.action) << ","
                      << "\"vehicle_id\":" << spm::jsonEscape(st.vehicleId) << ","
                      << "\"slot_id\":" << spm::jsonEscape(st.slotId) << ","
                      << "\"detail\":" << spm::jsonEscape(st.detail)
                      << "}";
        }
        std::cout << "]";

        std::cout << "}\n";
        return 0;
    } catch (const std::exception& ex) {
        std::cout << "{\"success\":false,\"error\":" << spm::jsonEscape(ex.what()) << "}\n";
        return 1;
    }
}
