UPDATE stops SET scheduled_time='16:00:00' WHERE route_id='r0000005-0000-0000-0000-000000000005' AND name='Deido';
UPDATE stops SET scheduled_time='16:10:00' WHERE route_id='r0000005-0000-0000-0000-000000000005' AND name='Bepanda';
UPDATE stops SET scheduled_time='16:17:00' WHERE route_id='r0000005-0000-0000-0000-000000000005' AND name='Makepe';
UPDATE stops SET scheduled_time='16:23:00' WHERE route_id='r0000005-0000-0000-0000-000000000005' AND name='Ndokoti';
UPDATE stops SET scheduled_time='16:32:00' WHERE route_id='r0000005-0000-0000-0000-000000000005' AND name='IUG Campus Gate';
UPDATE stops SET scheduled_time='16:00:00' WHERE route_id='r0000006-0000-0000-0000-000000000006' AND name='Yassa';
UPDATE stops SET scheduled_time='16:08:00' WHERE route_id='r0000006-0000-0000-0000-000000000006' AND name='Japoma';
UPDATE stops SET scheduled_time='16:16:00' WHERE route_id='r0000006-0000-0000-0000-000000000006' AND name='Logbaba';
UPDATE stops SET scheduled_time='16:23:00' WHERE route_id='r0000006-0000-0000-0000-000000000006' AND name='Cite des Palmiers';
UPDATE stops SET scheduled_time='16:30:00' WHERE route_id='r0000006-0000-0000-0000-000000000006' AND name='IUG Campus Gate';
INSERT IGNORE INTO student_assignments (id, student_id, route_id, stop_id, bus_id, direction, effective_from, active)
SELECT CONCAT('pm', LEFT(REPLACE(a1.id,'-',''),32)), a1.student_id, pm.id, ps.id, a1.bus_id, 'to_school', CURDATE(), 1
FROM student_assignments a1
JOIN routes am ON am.id=a1.route_id
JOIN routes pm ON pm.school_id=am.school_id AND pm.direction='to_school' AND pm.id<>a1.route_id
 AND REPLACE(pm.name,' (PM)','') = REPLACE(am.name,' (PM)','')
 AND pm.id IN (SELECT route_id FROM stops GROUP BY route_id HAVING MIN(scheduled_time)>='12:00:00')
JOIN stops s1 ON s1.id=a1.stop_id
JOIN stops ps ON ps.route_id=pm.id AND ps.name=s1.name
WHERE a1.active=1 AND a1.direction='to_school' AND a1.route_id LIKE 'r000000%';
SELECT LEFT(route_id,8) route, sequence, name, scheduled_time FROM stops WHERE route_id LIKE 'r000000%' AND route_id>'r0000003' ORDER BY route_id, sequence;
SELECT COUNT(*) evening_assignments FROM student_assignments WHERE active=1 AND direction='to_school' AND route_id IN ('r0000004-0000-0000-0000-000000000004','r0000005-0000-0000-0000-000000000005','r0000006-0000-0000-0000-000000000006');