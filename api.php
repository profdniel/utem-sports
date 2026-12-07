<?php
session_start();
header('Content-Type: application/json');
require 'config.php';
$pdo = new PDO(
    'mysql:host=' . DB_HOST . ';dbname=' . DB_NAME . ';charset=utf8mb4',
    DB_USER,
    DB_PASS,
    [
        PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
        PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    ],
);
$input = json_decode(file_get_contents('php://input'), true) ?: [];
$action = $_GET['a'] ?? '';
function sendJson($d, $c = 200)
{
    http_response_code($c);
    echo json_encode($d);
    exit();
}
// Small helper so we do not repeat prepare/execute everywhere
function runQuery($s, $p = [])
{
    global $pdo;
    $st = $pdo->prepare($s);
    $st->execute($p);
    return $st;
}
// Stop the request if the user is not logged in (or not an admin when needed)
function requireLogin($admin = false)
{
    if (empty($_SESSION['user'])) {
        sendJson(['error' => 'Please log in'], 401);
    }
    if ($admin && $_SESSION['user']['role'] !== 'admin') {
        sendJson(['error' => 'Admins only'], 403);
    }
    return $_SESSION['user'];
}
try {
    switch ($action) {
        case 'me':
            sendJson($_SESSION['user'] ?? null);
        case 'logout':
            session_destroy();
            sendJson(['ok' => 1]);
        // Check email + password, then keep the user in the session
        case 'login':
            $user = runQuery('SELECT * FROM users WHERE email=?', [
                trim($input['email'] ?? ''),
            ])->fetch();
            if (
                !$user ||
                !password_verify($input['password'] ?? '', $user['password'])
            ) {
                sendJson(['error' => 'Wrong email or password'], 401);
            }
            unset($user['password']);
            $_SESSION['user'] = $user;
            sendJson($user);
        // Create a new student account (password is hashed, never stored as plain text)
        case 'register':
            $e = trim($input['email'] ?? '');
            if (
                !preg_match('/^[^@\s]+@[^@\s]+$/', $e) ||
                strlen($input['password'] ?? '') < 6 ||
                !trim($input['name'] ?? '') ||
                !trim($input['faculty'] ?? '')
            ) {
                sendJson(
                    [
                        'error' =>
                            'Enter your name, faculty (or Staff), a valid email and a password of 6+ characters',
                    ],
                    422,
                );
            }
            if (runQuery('SELECT id FROM users WHERE email=?', [$e])->fetch()) {
                sendJson(['error' => 'Email already registered'], 422);
            }
            runQuery('INSERT INTO users(name,email,password,faculty) VALUES(?,?,?,?)', [
                trim($input['name']),
                $e,
                password_hash($input['password'], PASSWORD_DEFAULT),
                trim($input['faculty']),
            ]);
            $user = [
                'id' => $pdo->lastInsertId(),
                'name' => trim($input['name']),
                'email' => $e,
                'role' => 'student',
                'faculty' => trim($input['faculty']),
            ];
            $_SESSION['user'] = $user;
            sendJson($user);
        // List all courts
        case 'courts':
            requireLogin();
            sendJson(
                runQuery('SELECT c.*, ROUND(AVG(b.rating), 1) AS avg_rating FROM courts c LEFT JOIN bookings b ON b.court_id = c.id GROUP BY c.id ORDER BY c.type, c.name')->fetchAll(),
            );
        // Hours already taken on a court for one date (used by the booking popup)
        case 'slots':
            requireLogin();
            sendJson(
                runQuery(
                    "SELECT start_time, end_time FROM bookings WHERE court_id=? AND book_date=? AND status IN ('pending','confirmed')",
                    [$_GET['court_id'] ?? 0, $_GET['date'] ?? ''],
                )->fetchAll(),
            );

        

        // Equipment list with how many are still free to borrow
        case 'equipment':
            requireLogin();
            sendJson(runQuery("SELECT e.*, e.total_qty - COALESCE(SUM(CASE WHEN l.status IN ('pending','approved') THEN l.qty END),0) AS available FROM equipment e LEFT JOIN loans l ON l.equipment_id=e.id GROUP BY e.id ORDER BY e.category, e.name")->fetchAll());
        // STUDENT: ask to borrow equipment
        case 'borrow':
            $user = requireLogin();
            $qty = (int) ($input['qty'] ?? 0);
            $from = $input['borrow_date'] ?? '';
            $to = $input['return_date'] ?? '';
            $item = runQuery("SELECT e.*, e.total_qty - COALESCE(SUM(CASE WHEN l.status IN ('pending','approved') THEN l.qty END),0) AS available FROM equipment e LEFT JOIN loans l ON l.equipment_id=e.id WHERE e.id=? GROUP BY e.id", [$input['equipment_id'] ?? 0])->fetch();
            if (!$item || $qty < 1 || $qty > $item['available']) sendJson(['error' => 'Not enough stock for that quantity'], 422);
            if ($from < date('Y-m-d') || $to < $from) sendJson(['error' => 'Check your dates. Return date cannot be before the borrow date.'], 422);
            runQuery('INSERT INTO loans(user_id,equipment_id,qty,borrow_date,return_date) VALUES(?,?,?,?,?)', [$user['id'], $item['id'], $qty, $from, $to]);
            sendJson(['ok' => 1]);
        case 'my_loans':
            $user = requireLogin();
            sendJson(runQuery('SELECT l.*, e.name item FROM loans l JOIN equipment e ON e.id=l.equipment_id WHERE l.user_id=? ORDER BY l.created_at DESC', [$user['id']])->fetchAll());
        case 'cancel_loan':
            $user = requireLogin();
            runQuery("UPDATE loans SET status='cancelled' WHERE id=? AND user_id=? AND status='pending'", [$input['id'], $user['id']]);
            sendJson(['ok' => 1]);
        // ADMIN: all loan requests, pending first
        case 'loans':
            requireLogin(true);
            sendJson(runQuery("SELECT l.*, e.name item, u.name user, u.faculty FROM loans l JOIN equipment e ON e.id=l.equipment_id JOIN users u ON u.id=l.user_id ORDER BY l.status='pending' DESC, l.created_at DESC LIMIT 100")->fetchAll());
        // ADMIN: approve, reject, or mark as returned
        case 'loan_decide':
            requireLogin(true);
            $status = in_array($input['status'], ['approved', 'rejected', 'returned']) ? $input['status'] : 'rejected';
            runQuery('UPDATE loans SET status=? WHERE id=?', [$status, $input['id']]);
            sendJson(['ok' => 1]);
        // ADMIN: add or edit an equipment item
        case 'equipment_save':
            requireLogin(true);
            if (!empty($input['id'])) {
                runQuery('UPDATE equipment SET name=?,sport=?,category=?,total_qty=? WHERE id=?', [$input['name'], $input['sport'], $input['category'], $input['total_qty'], $input['id']]);
            } else {
                runQuery('INSERT INTO equipment(name,sport,category,total_qty) VALUES(?,?,?,?)', [$input['name'], $input['sport'], $input['category'], $input['total_qty']]);
            }
            sendJson(['ok' => 1]);
        case 'equipment_delete':
            requireLogin(true);
            try {
                runQuery('DELETE FROM equipment WHERE id=?', [$input['id']]);
            } catch (Exception $e) {
                sendJson(['error' => 'This item has loan history. Set its stock to 0 instead.'], 409);
            }
            sendJson(['ok' => 1]);
        case 'announcements':
            sendJson(
                runQuery(
                    'SELECT * FROM announcements ORDER BY (event_date IS NULL),event_date,created_at DESC',
                )->fetchAll(),
            );
        case 'my':
            $user = requireLogin();
            sendJson(
                runQuery(
                    'SELECT b.*,c.name court FROM bookings b JOIN courts c ON c.id=b.court_id WHERE user_id=? ORDER BY book_date DESC,start_time DESC',
                    [$user['id']],
                )->fetchAll(),
            );
        // Student sends a booking request. We check the time and any clash first.
        case 'book':
            $user = requireLogin();
            $d = $input['date'] ?? '';
            $s = $input['start'] ?? '';
            $e = $input['end'] ?? '';
            if (!$d || !$s || !$e || $e <= $s) {
                sendJson(['error' => 'End time must be after start time'], 422);
            }
            if ($d < date('Y-m-d')) {
                sendJson(['error' => 'Pick today or a later date'], 422);
            }
            $c = runQuery('SELECT * FROM courts WHERE id=?', [
                $input['court_id'] ?? 0,
            ])->fetch();
            if (!$c || $c['status'] !== 'active') {
                sendJson(['error' => 'This court is under maintenance'], 422);
            }
            if (
                runQuery(
                    "SELECT id FROM bookings WHERE court_id=? AND book_date=? AND status IN('pending','confirmed') AND start_time<? AND end_time>?",
                    [$c['id'], $d, $e, $s],
                )->fetch()
            ) {
                sendJson(
                    [
                        'error' =>
                            'That slot is already taken. Try another time.',
                    ],
                    409,
                );
            }
            runQuery(
                'INSERT INTO bookings(user_id,court_id,book_date,start_time,end_time) VALUES(?,?,?,?,?)',
                [$user['id'], $c['id'], $d, $s, $e],
            );
            sendJson(['ok' => 1]);
        // Student cancels their own booking
        case 'cancel':
            $user = requireLogin();
            runQuery(
                "UPDATE bookings SET status='cancelled' WHERE id=? AND user_id=? AND status IN('pending','confirmed')",
                [$input['id'], $user['id']],
            );
            sendJson(['ok' => 1]);
        // Student rates a game after it has happened (1 to 5)
        case 'rate':
            $user = requireLogin();
            $r = max(1, min(5, (int) $input['rating']));
            runQuery(
                "UPDATE bookings SET rating=? WHERE id=? AND user_id=? AND status='confirmed' AND book_date<=CURDATE()",
                [$r, $input['id'], $user['id']],
            );
            sendJson(['ok' => 1]);
        // ---------- admin ----------
        // ADMIN: see all booking requests, pending ones first
        case 'requests':
            requireLogin(true);
            sendJson(
                runQuery(
                    "SELECT b.*,u.name user,u.faculty,c.name court,c.type sport FROM bookings b JOIN users u ON u.id=b.user_id JOIN courts c ON c.id=b.court_id ORDER BY b.status='pending' DESC,book_date DESC LIMIT 100",
                )->fetchAll(),
            );
        // ADMIN: approve or reject a request
        case 'decide':
            requireLogin(true);
            runQuery('UPDATE bookings SET status=? WHERE id=?', [
                $input['status'] === 'confirmed' ? 'confirmed' : 'rejected',
                $input['id'],
            ]);
            sendJson(['ok' => 1]);
        // ADMIN: add a new court or update an existing one
        case 'court_save':
            requireLogin(true);
            if (!empty($input['id'])) {
                runQuery(
                    'UPDATE courts SET name=?,type=?,capacity=?,location=?,category=?,status=? WHERE id=?',
                    [
                        $input['name'],
                        $input['type'],
                        $input['capacity'],
                        $input['location'] ?? '',
                        $input['category'] ?? '',
                        $input['status'],
                        $input['id'],
                    ],
                );
            } else {
                runQuery(
                    'INSERT INTO courts(name,type,capacity,location,category,status) VALUES(?,?,?,?,?,?)',
                    [
                        $input['name'],
                        $input['type'],
                        $input['capacity'],
                        $input['location'] ?? '',
                        $input['category'] ?? '',
                        $input['status'],
                    ],
                );
            }
            sendJson(['ok' => 1]);
        // ADMIN: delete a court (blocked if it already has bookings)
        case 'court_delete':
            requireLogin(true);
            try {
                runQuery('DELETE FROM courts WHERE id=?', [$input['id']]);
            } catch (Exception $e) {
                sendJson(
                    [
                        'error' =>
                            'Court has bookings. Set it to maintenance instead.',
                    ],
                    409,
                );
            }
            sendJson(['ok' => 1]);
        case 'users':
            requireLogin(true);
            sendJson(
                runQuery(
                    'SELECT u.id,u.name,u.email,u.role,u.faculty,COUNT(b.id) bookings FROM users u LEFT JOIN bookings b ON b.user_id=u.id GROUP BY u.id',
                )->fetchAll(),
            );
        // ADMIN: post an announcement (e.g. Sukan Antara Fakulti)
        case 'ann_save':
            requireLogin(true);
            runQuery(
                'INSERT INTO announcements(title,body,category,event_date,image) VALUES(?,?,?,?,?)',
                [
                    $input['title'],
                    $input['body'],
                    $input['category'],
                    $input['event_date'] ?: null,
                    str_starts_with($input['image'] ?? '', 'data:image/') ? $input['image'] : null,
                ],
            );
            sendJson(['ok' => 1]);
        case 'ann_delete':
            requireLogin(true);
            runQuery('DELETE FROM announcements WHERE id=?', [$input['id']]);
            sendJson(['ok' => 1]);
        // ADMIN: numbers for the dashboard (totals, averages, charts)
        case 'stats':
            requireLogin(true);
            sendJson([
                'totals' => runQuery(
                    "SELECT COUNT(*) total,SUM(status='confirmed') confirmed,SUM(status='pending') pending,SUM(status IN('rejected','cancelled')) lost,ROUND(AVG(rating),2) avg_rating,ROUND(AVG(TIME_TO_SEC(TIMEDIFF(end_time,start_time))/3600),2) avg_hours,ROUND(COUNT(*)/GREATEST(1,DATEDIFF(MAX(book_date),MIN(book_date))+1),2) avg_per_day FROM bookings",
                )->fetch(),
                'by_court' => runQuery(
                    "SELECT c.name,c.type,COUNT(b.id) bookings,ROUND(AVG(b.rating),2) avg_rating FROM courts c LEFT JOIN bookings b ON b.court_id=c.id AND b.status<>'rejected' GROUP BY c.id ORDER BY bookings DESC",
                )->fetchAll(),
                'by_type' => runQuery(
                    'SELECT c.type name,COUNT(*) bookings FROM bookings b JOIN courts c ON c.id=b.court_id GROUP BY c.type',
                )->fetchAll(),
                'by_faculty' => runQuery("SELECT COALESCE(NULLIF(u.faculty,''),'Not set') AS label, COUNT(*) AS bookings FROM bookings b JOIN users u ON u.id=b.user_id GROUP BY label ORDER BY bookings DESC")->fetchAll(),
            'by_hour' => runQuery(
                    'SELECT HOUR(start_time) h,COUNT(*) n FROM bookings GROUP BY h ORDER BY h',
                )->fetchAll(),
                'users' => runQuery(
                    "SELECT COUNT(*) n FROM users WHERE role='student'",
                )->fetch()['n'],
            ]);
        default:
            sendJson(['error' => 'Unknown action'], 404);
    }
} catch (Exception $e) {
    sendJson(['error' => 'Server error: ' . $e->getMessage()], 500);
}
