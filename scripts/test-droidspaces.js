'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const dir = path.join(__dirname, '../android/app/src/main/assets/extensions/vscodroid.vscodroid-droidspaces-1.0.0');
const manifest = require(path.join(dir, 'package.json'));
let open, profile, terminal, confirm = false;
const answers = [];
const api = {
    env: { language: 'pt-br' },
    workspace: { isTrusted: true },
    commands: { registerCommand(id, fn) {
        assert.equal(id, manifest.contributes.commands[0].command);
        open = fn;
    } },
    TerminalProfile: class { constructor(options) { this.options = options; } },
    window: {
        registerTerminalProfileProvider(id, provider) {
            assert.equal(id, manifest.contributes.terminal.profiles[0].id);
            profile = provider;
        },
        showInputBox: () => answers.shift(),
        showWarningMessage: (_, options, action) => options.modal && confirm ? action : undefined,
        createTerminal: options => ({ show() { terminal = options; } }),
    },
};
const sandbox = { module: {}, require: id => { assert.equal(id, 'vscode'); return api; } };
vm.runInNewContext(fs.readFileSync(path.join(dir, 'extension.js'), 'utf8'), sandbox);
const { activate, terminalOptions } = sandbox.module.exports;
activate({ subscriptions: [], globalState: { get() {}, update() {} } });
async function run() {
    for (const bad of ['', '-n', 'a;b', 'a\nb', 'a b', '$(id)', '../a', 'a'.repeat(65)]) {
        assert.throws(() => terminalOptions(bad, 'root'));
        assert.throws(() => terminalOptions('server', bad));
    }
    answers.push('server', 'alice');
    await open();
    assert.equal(terminal, undefined);
    confirm = true;
    api.workspace.isTrusted = false;
    answers.push('server', 'alice');
    await open();
    assert.equal(answers.length, 2);
    api.workspace.isTrusted = true;
    await open();
    assert.equal(terminal.shellPath, '/system/bin/sh');
    assert.match(terminal.shellArgs[1], /exec su -c "\$1"/);
    assert.match(terminal.shellArgs[3], /--name=server enter alice/);
    answers.push('server', 'alice');
    assert.equal(await profile.provideTerminalProfile({ isCancellationRequested: true }), undefined);
    answers.push('server', 'alice');
    const result = await profile.provideTerminalProfile({ isCancellationRequested: false });
    assert.equal(result.options.name, terminal.name);
    console.log('Droidspaces terminal checks passed');
}
run().catch(error => { console.error(error); process.exitCode = 1; });
