// 1. 初始化画布和基础配置
const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');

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
let dropStart = Date.now();
let requestID = null;
let currentPiece = null;
let currentDifficulty = 'normal';
let dropInterval = 1000; // 下落间隔，毫秒

// 难度配置
const DIFFICULTY = {
    normal: 1000,   // 普通：1秒下落一次
    hard: 500,      // 困难：0.5秒下落一次
    extreme: 200    // 极难：0.2秒下落一次
};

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
const btnNormal = document.getElementById('btnNormal');
const btnHard = document.getElementById('btnHard');
const btnExtreme = document.getElementById('btnExtreme');
const restartBtn = document.getElementById('restartBtn');

function initBoard() {
    board = Array.from({ length: ROWS }, () => Array(COLS).fill(0));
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
    ctx.fillRect(0, 0, canvas.width, canvas.height);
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
                    document.getElementById('status').innerText = "游戏结束！最终分数：" + score;
                    // 启用按钮
                    btnNormal.disabled = false;
                    btnHard.disabled = false;
                    btnExtreme.disabled = false;
                    restartBtn.style.display = 'inline-block';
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
        document.getElementById('scoreDisplay').innerText = score;
    }
}

// 9. 游戏主循环
function drop() {
    const now = Date.now();
    if (now - dropStart > dropInterval) {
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

// 12. 游戏控制
function startGame(difficulty) {
    currentDifficulty = difficulty;
    dropInterval = DIFFICULTY[difficulty];
    
    // 重置状态
    initBoard();
    score = 0;
    gameOver = false;
    isPlaying = true;
    document.getElementById('scoreDisplay').innerText = "0";
    
    // 禁用难度按钮
    btnNormal.disabled = true;
    btnHard.disabled = true;
    btnExtreme.disabled = true;
    restartBtn.style.display = 'none';
    
    // 显示难度
    const diffText = { normal: '普通', hard: '困难', extreme: '极难' };
    document.getElementById('status').innerText = `当前难度：${diffText[difficulty]}，游戏进行中...`;
    
    // 开始游戏
    currentPiece = new Piece(Math.floor(Math.random() * 7) + 1);
    dropStart = Date.now();
    loop();
}

function restartGame() {
    startGame(currentDifficulty);
}