const { spawn } = require('child_process');
const path = require('path');
const electronPath = require('electron');

const cleanEnv = { ...process.env };
delete cleanEnv.ELECTRON_RUN_AS_NODE;

const child = spawn(electronPath, ['.'], {
  cwd: path.resolve(__dirname, '..'),
  env: cleanEnv,
  stdio: 'inherit',
});

child.on('exit', (code) => process.exit(code ?? 0));
