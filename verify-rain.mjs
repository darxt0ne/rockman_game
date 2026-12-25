// node verify-rain.mjs  ·  仅模拟 DOM 和画布启动，使用游戏的真实物理、输入和战斗逻辑。
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';

const html = readFileSync(new URL('index.html', import.meta.url), 'utf8');
const script = html.split('<script>')[1].split('</script>')[0];
const noop = () => {};
function load(hash) {
  const env = {
    window: {}, location: { hash }, navigator: {}, innerWidth: 1280, innerHeight: 720,
    performance, requestAnimationFrame: noop, addEventListener: noop, Image: class {},
    document: {
      getElementById: () => ({ style: {}, addEventListener: noop, getContext: noop }),
      querySelectorAll: () => [],
    },
  };
  // 固定敌人的初始相位和掉落。只跳过离屏贴图生成。
  const source = script.replace('\nbuildArt();', '');
  runInNewContext('let seed = 10; Math.random = () => (seed = seed * 16807 % 2147483647) / 2147483647;\n' + source, env);
  return env;
}

for (const hash of ['', '#function']) {
  const old = load(hash).window.__game;
  old.step(old.STEP);
  assert(old.player.onGround);
  old.teleport(hash ? 6 : 8);
  old.toggle(); old.step(old.STEP);
  assert(hash ? old.funcOn : old.chipOn);
}

const env = load('#rain'), g = env.window.__game;
const x = () => (g.player.x + 6) / 16;
const feet = () => (g.player.y + 28) / 16;
const where = () => '旗点 ' + (1 + g.checkpoint) + '，坐标 ' + x().toFixed(1) + ', ' + feet().toFixed(1);
function run(n, keys = '', end = () => false) {
  for (let i = 0; i < n; i++) {
    const held = (typeof keys === 'function' ? keys(i) : keys).split(' ');
    for (const action of ['left', 'right', 'up', 'down', 'jump', 'shoot', 'dash'])
      g.setSrc(g.kb, action, held.includes(action));
    g.step(g.STEP);
    for (const a in g.pressed) g.pressed[a] = false;
    const p = g.player;
    assert(!env.overlapsSolid(p.x, p.y, p.w, p.h), '进入墙体 ' + where());
    if (end()) return;
  }
}
const fire = dir => i => dir + (i % 17 === 0 ? ' shoot' : '');
function walk(tx) {
  const right = x() < tx, arrived = () => right ? x() >= tx : x() <= tx;
  run(600, fire(right ? 'right' : 'left'), arrived);
  assert(arrived(), '无法到达 ' + tx + '，' + where());
}
const jump = (dir = 'right', n = 70) => run(n, fire(dir + ' jump'));

// 普通难度，全程不传送，不设置坐标、血量或芯片。
walk(9); jump(); walk(14); jump(); walk(18); jump();
walk(61); walk(46); run(112, 'up');
assert.equal(feet(), 17);
walk(52); jump('right', 45); walk(63); run(108, 'up');
assert.equal(feet(), 12);
walk(54); jump('left', 45); walk(46); run(108, 'up');
assert.equal(feet(), 7);
walk(55); jump(); walk(71); walk(74); run(90, fire(''));
walk(99); assert.equal(feet(), 11);
walk(142); walk(154); jump('right', 32); run(2, 'right'); jump('right', 34);
walk(163); walk(183); walk(213); assert.equal(feet(), 7);
walk(245);
assert.equal(g.bolts, 5);
assert.equal(g.boss4.state, 'intro');
assert.equal(env.tileAt(236, 21), 'D');
g.toggle(); run(1); assert(!g.rainOn);
run(3000, i => {
  const p = g.player;
  const turn = p.facing * (g.boss4.x - p.x) < 0 ? (p.facing > 0 ? 'left' : 'right') : '';
  return (i % 14 <= 3 ? 'shoot ' : '') + turn;
}, () => g.boss4.state === 'dead');
assert.equal(g.boss4.hp, 0);
assert.equal(env.tileAt(260, 21), 'D');
walk(249); run(115);
assert(g.rainOwned);
assert.equal(env.tileAt(260, 21), '.');
walk(271); run(180, 'right dash'); assert(x() < 273);
g.toggle(); walk(302); assert(g.rainOn);
g.toggle(); walk(312); assert.equal(feet(), 10);
g.toggle(); walk(343);
assert(g.goalReached && g.bolts === 5 && g.checkpoint === 9);
console.log('普通难度通关，金螺丝 5/5，逆流试炼通过');

env.restartAll();
assert(!g.rainOwned && !g.rainOn && !g.goalReached && !g.bolts);
for (const [key, hp] of [['easy', 17], ['normal', 22], ['hard', 28]]) {
  env.setDifficulty(key);
  for (let i = 0; i < 10; i++) {
    g.teleport(i); run(2);
    assert(g.player.onGround && g.checkpoint === i && g.rainOwned === (i >= 7));
  }
  g.teleport(6); walk(240);
  assert.equal(g.boss4.hp, hp);
  env.killPlayer(); run(180);
  assert(g.checkpoint === 6 && !g.player.dead && g.boss4.state === 'none');
  assert.equal(env.tileAt(236, 21), '.');
  assert.equal(env.tileAt(260, 21), 'D');
}
console.log('三档难度、10 个旗点、战败重生、重新开始和前两关基础操作正常');
