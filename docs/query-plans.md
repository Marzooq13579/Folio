# PostgreSQL query plan evidence (local PostgreSQL 16.1)

Executed on a tiny isolated database containing only synthetic test accounts. These are illustrative observations, not production benchmarks.

## Scoped lexical search

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM notes
WHERE user_id = (SELECT id FROM users WHERE email LIKE 'browser-%' LIMIT 1)
  AND search_vector @@ websearch_to_tsquery('english','Sunrise');
```

Observed: Bitmap Heap Scan on notes, Bitmap Index Scan on notes_category using the owner predicate, followed by search_vector filter; exact heap block = 1, 1 row, execution time 0.110 ms. The GIN FTS index exists but was not selected on this very small dataset. On larger representative data, inspect the chosen plan rather than forcing index usage.

## Scoped overdue tasks

```sql
EXPLAIN (ANALYZE, BUFFERS)
SELECT id FROM tasks
WHERE user_id = (SELECT id FROM users WHERE email LIKE 'browser-%' LIMIT 1)
  AND status <> 'done' AND due_date < CURRENT_DATE
ORDER BY due_date,id;
```

Observed: Index Only Scan using tasks_owner_status_due with owner and due-date index condition, status filter, then quicksort (25kB), heap fetches 0, execution time 0.071 ms. The selected synthetic account had no qualifying overdue tasks; actual API queries bind the authenticated owner's ID and configured workspace date instead of choosing an account.

The API allowlists sort expressions, binds all user values, uses stable ID tie-breakers and scopes every query to the owner. Offset pagination and correlated tag retrieval are simple for the expected assignment dataset; revisit after measuring real workloads.
