<?php
require_once __DIR__ . '/../includes/auth.php';
$u = auth_required();
$action = qparam('action', 'students_csv');

if ($action === 'students_csv') {
    require_method('POST');
    require_permission('data.import');
    $csv = file_get_contents('php://input');
    if ($csv === false || trim($csv) === '') {
        $csv = $_POST['csv'] ?? ''; // form fallback (no file-upload path)
    }
    if (trim((string)$csv) === '') json_err('CSV body required', 422);

    $lines = array_values(array_filter(array_map('trim', explode("
", str_replace(["
",""], "
", $csv)))));
    if (count($lines) < 1) json_err('Empty CSV', 422);
    $header = array_map('strtolower', array_map('trim', str_getcsv($lines[0])));
    // University CSV: matricule_no is accepted as an alias for admission_no (same column)
    if (!in_array('admission_no', $header, true) && in_array('matricule_no', $header, true)) { $header = array_map(function ($h) { return $h === 'matricule_no' ? 'admission_no' : $h; }, $header); }
    $need = ['admission_no','full_name'];
    foreach ($need as $c) if (!in_array($c, $header, true)) json_err("Missing CSV column: $c", 422);
    $idx = array_flip($header);

    $pdo = db();
    $pdo->beginTransaction();
    $created = 0; $skipped = 0; $errors = [];
    try {
        $ins = $pdo->prepare("INSERT IGNORE INTO students (id, school_id, admission_no, full_name, grade, programme, study_level, consent_granted)
                              VALUES (:i,:s,:a,:n,:g,:p,:sl,:c)");
        for ($i = 1; $i < count($lines); $i++) {
            $row = str_getcsv($lines[$i]);
            $get = function ($k) use ($row, $idx) { return isset($idx[$k]) && isset($row[$idx[$k]]) ? trim((string)$row[$idx[$k]]) : ''; };
            $adm = $get('admission_no'); $name = $get('full_name');
            if ($adm === '' || $name === '') { $skipped++; $errors[] = 'row '.($i+1).': admission_no/full_name required'; continue; }
            $grade = $get('grade');
            $programme = isset($idx['programme']) ? substr($get('programme'), 0, 120) : '';
            $studyLevel = $get('study_level'); if ($studyLevel === '') $studyLevel = $get('level');
            $ins->execute([
                ':i' => uuid(), ':s' => $u['school_id'],
                ':a' => substr($adm, 0, 40), ':n' => substr($name, 0, 120),
                ':g' => $grade === '' ? null : (int)$grade,
                ':p' => $programme === '' ? null : $programme,
                ':sl' => $studyLevel === '' ? null : (int)$studyLevel,
                ':c' => (int)($get('consent_granted') ?: 0),
            ]);
            $ins->rowCount() > 0 ? $created++ : $skipped++;
        }
        $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $e;
    }
    audit_log('DATA_IMPORTED', 'students', null, ['created' => $created, 'skipped' => $skipped]);
    json_out(['created' => $created, 'skipped' => $skipped, 'errors' => array_slice($errors, 0, 50)]);
}

json_err('Unknown action', 404);
