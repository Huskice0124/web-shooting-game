<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');

// --- 1. 資料庫連線設定 ---
$host = 'localhost';
$db   = 'st111108001';   // 你的資料庫名稱
$user = 'st111108001';   // 你的資料庫帳號
$pass = 'st111108001'; // 你的資料庫密碼

$dsn = "mysql:host=$host;dbname=$db;charset=utf8mb4";
$options = [
    PDO::ATTR_ERRMODE            => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES   => false,
];

try {
    $pdo = new PDO($dsn, $user, $pass, $options);
} catch (\PDOException $e) {
    echo json_encode(['error' => '資料庫連線失敗: ' . $e->getMessage()]);
    exit;
}

$method = $_SERVER['REQUEST_METHOD'];

// --- 2. 接收分數 (寫入資料庫) ---
if ($method === 'POST') {
    $data = json_decode(file_get_contents('php://input'), true);
    
    $name = isset($data['name']) ? trim($data['name']) : '宇宙勇者';
    $score = isset($data['score']) ? (int)$data['score'] : 0;
    $stage = isset($data['stage']) ? (int)$data['stage'] : 1;

    if ($name === '') $name = '宇宙勇者';

    if ($score > 0) {
        // 對應截圖中的欄位：player_name, score, stage
        $stmt = $pdo->prepare('INSERT INTO leaderboard (player_name, score, stage) VALUES (?, ?, ?)');
        $stmt->execute([$name, $score, $stage]);
    }
    
    echo json_encode(['status' => 'success']);
} 
// --- 3. 讀取排行榜 ---
elseif ($method === 'GET') {
    // 對應截圖中的欄位：player_name, score, stage
    $stmt = $pdo->query('SELECT player_name, score, stage FROM leaderboard ORDER BY score DESC LIMIT 10');
    $results = $stmt->fetchAll();
    echo json_encode($results);
}
?>