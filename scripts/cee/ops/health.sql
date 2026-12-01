-- CEE visual health checks. Read-only: every statement is a SELECT.
-- Run against the database the app uses, e.g. in the Supabase SQL editor, or:
--   psql "$DB_URL" -v days=7 -f scripts/cee/ops/health.sql
-- Results contain no names or emails: student ids only appear as counts.
\if :{?days}
\else
  \set days 7
\endif

\echo '1. Is the feature on? (cee_visual_enabled)'
SELECT key, value, updated_at FROM cee_settings WHERE key = 'cee_visual_enabled';

\echo '2. Player starts by mode, last :days days (3d / diagram / fallback)'
SELECT coalesce(payload->>'mode', '?') AS mode, count(*) AS starts, count(DISTINCT student_id) AS students
FROM cee_player_events
WHERE type = 'PLAYER_READY' AND received_at > now() - make_interval(days => :days)
GROUP BY 1 ORDER BY 2 DESC;

\echo '3. Fallbacks by reason (NO_WEBGL, LOAD_FAILED, CONTEXT_LOST, USER_CHOICE), and the 3D fallback rate'
SELECT coalesce(payload->>'reason', '?') AS reason, count(*) AS times,
       round(100.0 * count(*) / nullif((SELECT count(*) FROM cee_player_events
         WHERE type = 'PLAYER_READY' AND received_at > now() - make_interval(days => :days)), 0), 1) AS pct_of_starts
FROM cee_player_events
WHERE type = 'FALLBACK_SHOWN' AND received_at > now() - make_interval(days => :days)
GROUP BY 1 ORDER BY 2 DESC;

\echo '4. Player errors by code and visual version'
SELECT payload->>'code' AS code, asset_version_id, count(*) AS times, max(received_at) AS last_seen
FROM cee_player_events
WHERE type = 'PLAYER_ERROR' AND received_at > now() - make_interval(days => :days)
GROUP BY 1, 2 ORDER BY 3 DESC LIMIT 20;

\echo '5. Upload pipeline: failed or dead jobs, and versions stuck for over an hour'
SELECT j.step, j.status, j.attempts, left(j.last_error, 120) AS last_error, j.updated_at, v.id AS version_id
FROM cee_asset_jobs j JOIN cee_asset_versions v ON v.id = j.asset_version_id
WHERE j.status IN ('FAILED', 'DEAD')
   OR (v.status IN ('UPLOADING', 'VALIDATING') AND v.created_at < now() - interval '1 hour')
ORDER BY j.updated_at DESC LIMIT 20;

\echo '6. Scanning: validated versions by scan status (NOT_SCANNED stays until decision D7)'
SELECT scan_status, count(*) FROM cee_asset_versions WHERE status = 'VALIDATED' GROUP BY 1 ORDER BY 1;

\echo '7. Live lessons whose pinned visuals are not servable (must be 0 rows)'
SELECT p.lesson_id, la.asset_version_id, v.status, v.scan_status, (v.published_key IS NOT NULL) AS promoted
FROM cee_publications p
JOIN cee_lesson_assets la ON la.lesson_revision_id = p.lesson_revision_id
JOIN cee_asset_versions v ON v.id = la.asset_version_id
WHERE p.superseded_at IS NULL AND p.archived_at IS NULL
  AND (v.status <> 'VALIDATED' OR v.scan_status <> 'CLEAN' OR v.published_key IS NULL);

\echo '8. Completion per live lesson'
SELECT p.lesson_id,
       count(DISTINCT e.student_id) FILTER (WHERE e.type = 'LESSON_OPENED') AS opened,
       (SELECT count(*) FROM cee_student_progress sp WHERE sp.publication_id = p.id AND sp.state = 'COMPLETED') AS completed
FROM cee_publications p
LEFT JOIN cee_player_events e ON e.publication_id = p.id
WHERE p.superseded_at IS NULL AND p.archived_at IS NULL
GROUP BY p.id, p.lesson_id ORDER BY opened DESC;

\echo '9. Questions most often answered wrong (all attempts, live lessons)'
SELECT a->>'questionRevisionId' AS question_revision_id,
       count(*) AS answered,
       round(100.0 * count(*) FILTER (WHERE (a->>'correct')::boolean IS NOT TRUE) / count(*), 1) AS pct_wrong
FROM cee_attempts t
JOIN cee_publications p ON p.id = t.publication_id AND p.superseded_at IS NULL AND p.archived_at IS NULL
CROSS JOIN LATERAL jsonb_array_elements(t.answers) a
GROUP BY 1 HAVING count(*) >= 5 ORDER BY 3 DESC LIMIT 20;

\echo '10. Review backlog: open reviews by gate, and the oldest'
SELECT gate, count(*) AS open, min(requested_at) AS oldest
FROM cee_review_requests WHERE status = 'OPEN' GROUP BY 1 ORDER BY 3;

\echo '11. Practice: parts most often missed (first tries and all tries, live lessons)'
SELECT t.id AS task_id, left(t.prompt, 60) AS prompt, t.target_hotspot_id AS answer,
       count(*) AS tries,
       round(100.0 * count(*) FILTER (WHERE NOT a.correct) / count(*), 1) AS pct_wrong,
       mode() WITHIN GROUP (ORDER BY a.picked_hotspot_id) FILTER (WHERE NOT a.correct) AS most_common_wrong_pick
FROM cee_identify_attempts a
JOIN cee_identify_tasks t ON t.id = a.task_id
JOIN cee_publications p ON p.id = a.publication_id AND p.superseded_at IS NULL AND p.archived_at IS NULL
WHERE a.submitted_at > now() - make_interval(days => :days)
GROUP BY t.id, t.prompt, t.target_hotspot_id HAVING count(*) >= 5 ORDER BY pct_wrong DESC LIMIT 20;
