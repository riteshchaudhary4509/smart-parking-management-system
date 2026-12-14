# Time & Space Complexity Analysis

## Summary Comparison Table

| Module | Technique | Algorithm | Best Time | Average Time | Worst Time | Auxiliary Space |
|---|---|---|---|---|---|---|
| Request Scheduler | Divide & Conquer | Merge Sort | `O(n log n)` | `O(n log n)` | `O(n log n)` | `O(n)` |
| Slot Allocator | Greedy | Nearest Available Slot | `O(n)` | `O(n)` | `O(n)` | `O(1)` |
| Revenue Planner | Dynamic Programming | 0/1 Knapsack | `O(nW)` | `O(nW)` | `O(nW)` | `O(nW)` |
| Conflict Resolver | Backtracking | Constraint Assignment | `O(V * S)` | `O(S^V)` pruned | `O(S^V)` | `O(V)` |

---

## Detailed Derivations

### 1. Merge Sort (`cpp/merge_sort.cpp`)
- **Recurrence Relation:** `T(n) = 2T(n/2) + O(n)`
- By the Master Theorem (`a = 2, b = 2, f(n) = n = Theta(n^(log_2 2))`), Case 2 applies:
  - **Time Complexity:** `Theta(n log n)` across best, average, and worst cases.
- **Space Complexity:** Temporary subarrays `L` and `R` require `O(n)` combined extra memory at each merge level, plus `O(log n)` recursion stack frames -> **`O(n)`**.

### 2. Greedy Nearest Slot Allocation (`cpp/greedy_allocation.cpp`)
- Performs a single linear scan over all `n` parking slots.
- Compatibility check, status/reservation check, and distance comparison are `O(1)` per slot.
- **Time Complexity:** **`O(n)`**.
- **Auxiliary Space Complexity:** Only scalar indices (`bestIdx`, `minDistance`, counters) are maintained -> **`O(1)`**.

### 3. 0/1 Knapsack Dynamic Programming (`cpp/knapsack.cpp`)
- Constructs a 2D DP table of dimensions `(n + 1) x (W + 1)` where `n` is the number of candidate requests and `W` is the capacity in slot-hours.
- Each cell `DP[i][w]` is computed in `O(1)` time using `DP[i-1][w]` and `DP[i-1][w - wt[i]]`.
- **Time Complexity:** **`O(nW)`** (pseudo-polynomial). Backtracking the table takes `O(n)`.
- **Space Complexity:** **`O(nW)`** to store the full 2D table (retained in full so the DAA Lab UI can visualize every state transition).

### 4. Backtracking Constraint-Based Slot Assignment (`cpp/backtracking.cpp`)
- Let `V` be the number of vehicles to assign and `S` be the number of parking slots.
- At recursion depth `vIdx` (`0 <= vIdx < V`), the solver checks up to `S` slots and branches on constraint-satisfying candidates.
- **Worst-Case Time Complexity:** **`O(S^V)`** (tightly `O(S! / (S - V)!)` when `S >= V`, heavily pruned in practice by compatibility, occupancy, reservation, and distance constraints).
- **Auxiliary Space Complexity:** Recursion depth is at most `V`, and `current` has length `V` -> **`O(V)`** (plus `O(S)` boolean `used` marker array).
