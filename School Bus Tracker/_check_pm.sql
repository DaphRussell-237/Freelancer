INSERT IGNORE INTO student_assignments (id, student_id, route_id, stop_id, bus_id, direction, effective_from, active)
SELECT CONCAT('pm', LEFT(REPLACE(a1.id,'-',''),32)), a1.student_id, 'r0000004-0000-0000-0000-000000000004', ps.id, a1.bus_id, 'to_school', CURDATE(), 1
FROM student_assignments a1 JOIN stops s1 ON s1.id=a1.stop_id
JOIN stops ps ON ps.route_id='r0000004-0000-0000-0000-000000000004' AND ps.name=s1.name
WHERE a1.active=1 AND a1.direction='to_school' AND a1.route_id='r0000001-0000-0000-0000-000000000001';
SELECT COUNT(*) total_evening FROM student_assignments WHERE active=1 AND route_id IN ('r0000004-0000-0000-0000-000000000004','r0000005-0000-0000-0000-000000000005','r0000006-0000-0000-0000-000000000006');
SELECT s.full_name, LEFT(a.route_id,8) rt FROM students s JOIN student_assignments a ON a.student_id=s.id AND a.active=1 WHERE a.direction='to_school' AND a.route_id='r0000001-0000-0000-0000-000000000001' AND NOT EXISTS (SELECT 1 FROM student_assignments e WHERE e.student_id=s.id AND e.active=1 AND e.route_id='r0000004-0000-0000-0000-000000000004');