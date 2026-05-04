// 1. 初始化画布和基础配置
const socket = io();
const myCanvas = document.getElementById('myCanvas');
const oppCanvas = document.getElementById('oppCanvas');
const ctx = myCanvas.getContext('2d');
const oppCtx = oppCanvas.getContext('2d');

const COLS = 12;
const ROWS = 24;
const BLOCK_SIZE = 20;

const colors = [
    null,
    '#FF0D72', '#0DC2FF', '#0DFF72', '#F538FF', '#FF8E0D', '#FFE138', '#3877FF',
];

// 2. 游戏全局状态
let board = [];
let score = 0;
let gameOver = false;
let isPlaying = false;
let isMatching = false; // 新增：是否正在匹配中
let dropStart = Date.now();
let requestID = null;
let currentPiece = null;

const SHAPES = [
    [],
    [[0, 0, 0], [1, 1, 1], [0, 1, 0]],
    [[2, 2], [2, 2]],
    [[0, 3, 0], [0, 3, 0], [0, 3, 3]],
    [[0, 4, 0], [0, 4, 0], [4, 4, 0]],
    [[0, 0, 0, 0], [5, 5, 5, 5]],
    [[0, 6, 6], [6, 6, 0]],
    [[7, 7, 0], [0, 7, 7]]
];

// 3. 页面初始化
const username = localStorage.getItem('username');
if(!username) window.location.href = '/index.html';
document.getElementById('playerName').innerText = username;

const startBtn = document.getElementById('startBtn');
const cancelBtn = document.getElementById('cancelBtn');

function initBoard() {
    board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
    oppCtx.fillStyle = '#000';
    oppCtx.fillRect(0, 0, oppCanvas.width, oppCanvas.height);
}

// 4. 方块类
class Piece {
    constructor(type) {
        this.type = type;
        this.shape = SHAPES[type];
        this.x = Math.floor(COLS / 2) - Math.floor(this.shape[0].length / 2);
        this.y = 0;
    }

    draw(context) {
        this.shape.forEach((row, y) => {
            row.forEach((value, x) => {
                if (value) {
                    context.fillStyle = colors[value];
                    context.fillRect(
                        (this.x + x) * BLOCK_SIZE, 
                        (this.y + y) * BLOCK_SIZE, 
                        BLOCK_SIZE - 1, 
                        BLOCK_SIZE - 1
                    );
                }
            });
        });
    }
}

// 5. 绘制函数
function draw() {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, myCanvas.width, myCanvas.height);
    drawBoard(ctx, board);
    if(currentPiece) currentPiece.draw(ctx);
}

function drawBoard(context, boardToDraw) {
    boardToDraw.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value) {
                context.fillStyle = colors[value];
                context.fillRect(x * BLOCK_SIZE, y * BLOCK_SIZE, BLOCK_SIZE - 1, BLOCK_SIZE - 1);
            }
        });
    });
}

// 6. 碰撞检测
function collision(piece, offsetX = 0, offsetY = 0, newShape = null) {
    const shape = newShape || piece.shape;
    for (let y = 0; y < shape.length; y++) {
        for (let x = 0; x < shape[y].length; x++) {
            if (shape[y][x]) {
                const newX = piece.x + x + offsetX;
                const newY = piece.y + y + offsetY;
                if (newX < 0 || newX >= COLS || newY >= ROWS) return true;
                if (newY < 0) continue;
                if (board[newY][newX]) return true;
            }
        }
    }
    return false;
}

// 7. 合并方块
function merge() {
    currentPiece.shape.forEach((row, y) => {
        row.forEach((value, x) => {
            if (value) {
                if (currentPiece.y + y < 0) {
                    gameOver = true;
                    isPlaying = false;
                    socket.emit('gameOver');
                    document.getElementById('status').innerText = "游戏结束！你输了";
                    startBtn.disabled = false;
                    cancelBtn.style.display = 'none';
                    cancelAnimationFrame(requestID);
                    return;
                }
                board[currentPiece.y + y][currentPiece.x + x] = value;
            }
        });
    });
}

// 8. 消除行
function clearLines() {
    let linesCleared = 0;
    for (let y = ROWS - 1; y >= 0; y--) {
        if (board[y].every(cell => cell !== 0)) {
            board.splice(y, 1);
            board.unshift(Array(COLS).fill(0));
            score += 10;
            linesCleared++;
            y++;
        }
    }
    if (linesCleared > 0) {
        document.getElementById('myScore').innerText = score;
    }
}

// 9. 游戏主循环
function drop() {
    const now = Date.now();
    if (now - dropStart > 1000) {
        moveDown();
        dropStart = now;
    }
    if (!gameOver) {
        requestID = requestAnimationFrame(loop);
    }
}

function loop() {
    draw();
    drop();
}

// 10. 移动控制
function moveDown() {
    if (!collision(currentPiece, 0, 1)) {
        currentPiece.y++;
    } else {
        merge();
        if (!gameOver) {
            clearLines();
            currentPiece = new Piece(Math.floor(Math.random() * 7) + 1);
            socket.emit('updateState', board, score);
        }
    }
    draw();
}

function moveDir(dir) {
    if (!collision(currentPiece, dir, 0)) {
        currentPiece.x += dir;
        draw();
    }
}

function rotate() {
    const newShape = currentPiece.shape[0].map((_, i) =>
        currentPiece.shape.map(row => row[i]).reverse()
    );
    if (!collision(currentPiece, 0, 0, newShape)) {
        currentPiece.shape = newShape;
        draw();
    }
}

// 11. 键盘监听
document.addEventListener('keydown', (e) => {
    if(!isPlaying || gameOver) return;
    if (e.key === 'ArrowLeft') moveDir(-1);
    else if (e.key === 'ArrowRight') moveDir(1);
    else if (e.key === 'ArrowDown') moveDown();
    else if (e.key === 'ArrowUp') rotate();
});

// 12. 匹配逻辑
startBtn.onclick = findMatch;
cancelBtn.onclick = cancelMatch; // 新增：取消匹配按钮事件

function findMatch() {
    initBoard();
    score = 0;
    gameOver = false;
    document.getElementById('myScore').innerText = "0";
    document.getElementById('oppScore').innerText = "0";
    
    socket.emit('findMatch', username);
    isMatching = true;
    
    // 切换按钮显示
    startBtn.disabled = true;
    startBtn.style.display = 'none';
    cancelBtn.style.display = 'inline-block';
    document.getElementById('status').innerText = "正在匹配对手...";
}

// 新增：取消匹配函数
function cancelMatch() {
    socket.disconnect(); // 断开socket连接
    socket.connect();    // 重新连接，重置状态
    
    isMatching = false;
    
    // 切换按钮显示
    startBtn.disabled = false;
    startBtn.style.display = 'inline-block';
    cancelBtn.style.display = 'none';
    document.getElementById('status').innerText = "已取消匹配，点击下方按钮开始匹配对手";
}

// 13. 服务器事件监听
socket.on('waiting', () => {
    document.getElementById('status').innerText = "已进入房间，正在等待对手加入...";
});

socket.on('startGame', () => {
    isMatching = false;
    isPlaying = true;
    
    cancelBtn.style.display = 'none'; // 游戏开始后隐藏取消按钮
    
    document.getElementById('status').innerText = "对手已连接！游戏开始！";
    currentPiece = new Piece(Math.floor(Math.random() * 7) + 1);
    dropStart = Date.now();
    loop();
});

socket.on('opponentUpdate', (recvBoard, recvScore) => {
    document.getElementById('oppScore').innerText = recvScore;
    oppCtx.fillStyle = '#000';
    oppCtx.fillRect(0, 0, oppCanvas.width, oppCanvas.height);
    drawBoard(oppCtx, recvBoard);
});

socket.on('youWin', () => {
    gameOver = true;
    isPlaying = false;
    document.getElementById('status').innerText = "恭喜！对手出局，你赢了！";
    startBtn.disabled = false;
    startBtn.style.display = 'inline-block';
    cancelAnimationFrame(requestID);
});

socket.on('opponentLeft', () => {
    if(isPlaying && !gameOver) {
        gameOver = true;
        isPlaying = false;
        document.getElementById('status').innerText = "对手已退出房间，你获胜！";
        startBtn.disabled = false;
        startBtn.style.display = 'inline-block';
        cancelAnimationFrame(requestID);
    }
});