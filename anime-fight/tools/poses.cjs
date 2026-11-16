// Pose contact sheets: node tools/poses.cjs <sheetName> <char> <view> pose1 pose2 ...
const { spawnSync } = require('child_process');
const [name, char, view, ...poses] = process.argv.slice(2);
const jobs = poses.map((p) => ({ char, pose: p, view }));
const r = spawnSync('node', [__dirname + '/still.cjs', name, '--w', '400', '--h', '520', '--tw', '300', '--cols', '6', '--debug', JSON.stringify(jobs)], { stdio: 'inherit' });
process.exit(r.status);
