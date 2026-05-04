const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { initDb, addUser, findUser } = require('./db');

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const SECRET_KEY = 'tetris_secret_202405'; // 实训用，无需修改

// 初始化数据库
initDb();

// 中间件
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

// 等待匹配的玩家队列
let waitingPlayer = null; 

// --- 用户认证接口 ---
// 注册接口
app.post('/register', async (req, res) => {
    const { username, password } = req.body;
    try {
        const hashedPassword = await bcrypt.hash(password, 8);
        addUser(username, hashedPassword, (id) => {
            res.json({ success: true, message: '注册成功', id });
        });
    } catch (e) {
        res.status(500).json({ success: false, message: '用户名已存在' });
    }
});

// 登录接口
app.post('/login', (req, res) => {
    const { username, password } = req.body;
    findUser(username, async (user) => {
        if (!user) return res.status(404).json({ message: '用户不存在' });
        
        const validPass = await bcrypt.compare(password, user.password);
        if (!validPass) return res.status(400).json({ message: '密码错误' });

        const token = jwt.sign({ id: user.id, username: user.username }, SECRET_KEY);
        res.json({ success: true, token, username: user.username });
    });
});

// --- 游戏联机核心逻辑 (Socket.io实时通信) ---
io.on('connection', (socket) => {
    console.log('用户已连接，ID: ' + socket.id);

    // 玩家点击匹配
    socket.on('findMatch', (username) => {
        socket.username = username;
        
        if (waitingPlayer) {
            // 有等待的玩家，配对成功，创建房间
            socket.roomId = waitingPlayer.roomId;
            socket.join(socket.roomId);
            
            // 通知双方游戏开始
            io.to(socket.roomId).emit('startGame');
            waitingPlayer = null;
            console.log('配对成功，房间号：' + socket.roomId);
        } else {
            // 无等待玩家，创建房间进入等待
            socket.roomId = 'room-' + socket.id;
            socket.join(socket.roomId);
            waitingPlayer = { id: socket.id, username: username, roomId: socket.roomId };
            socket.emit('waiting');
        }
    });

    // 同步自己的游戏状态给对手
    socket.on('updateState', (board, score) => {
        socket.to(socket.roomId).emit('opponentUpdate', board, score, socket.username);
    });

    // 玩家游戏失败
    socket.on('gameOver', () => {
        socket.to(socket.roomId).emit('youWin');
    });

    // 玩家断开连接
    socket.on('disconnect', () => {
        if (waitingPlayer && waitingPlayer.id === socket.id) {
            waitingPlayer = null;
        }
        socket.to(socket.roomId).emit('opponentLeft');
        console.log('用户已断开：' + socket.id);
    });
});

// 启动服务器，监听3000端口
server.listen(3000, () => {
    console.log('✅ 服务器启动成功！请打开浏览器访问 http://localhost:3000');
});