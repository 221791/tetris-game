const sqlite3 = require('sqlite3').verbose();
const path = require('path');
const db = new sqlite3.Database(path.join(__dirname, 'tetris.db'));

function initDb() {
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        password TEXT
    )`);
}

function addUser(username, password, callback) {
    db.run('INSERT INTO users (username, password) VALUES (?, ?)', [username, password], function(err) {
        if (err) throw err;
        callback(this.lastID);
    });
}

function findUser(username, callback) {
    db.get('SELECT * FROM users WHERE username = ?', [username], (err, row) => {
        callback(row);
    });
}

module.exports = { initDb, addUser, findUser };