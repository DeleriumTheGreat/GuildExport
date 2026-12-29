'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { describe, loginTime } = require('./roster.cjs');

function readText(filename) {
    const bytes = fs.readFileSync(filename);
    const encoding = bytes[0] === 255 && bytes[1] === 254 ? 'utf16le' : 'utf8';
    return bytes.toString(encoding).replace(/^\uFEFF/, '');
}

function check(valid, reason = 'Invalid or incomplete roster. Repeat /guildexport.') {
    if (!valid) throw Error(reason);
}

const numeric = s => s === '' || /^-?\d+$/.test(s);
const yesNo = s => ['Yes', 'No', ''].includes(s);
function member(fields, version, access) {
    const [name, title, rankId, level, login, id, career, careerId, allianceId, zoneId,
        zone, bearer, recruiter, captain, founder, available, note, officer, year, month, day, hour,
        inParty, inWarband, openParty, guildParty, allianceParty] = fields;
    check(name && numeric(rankId) && numeric(level));
    loginTime(login);
    const core = { name: decodeURIComponent(name), title: decodeURIComponent(title), rankId, level, login };
    if (version === 'GE1') {
        check(fields.length === 6 && ['Online','Offline',''].includes(fields[5]));
        return { ...core, status: fields[5] };
    }
    const groupFields = { inParty, inWarband, openParty, guildParty, allianceParty };
    if (version === 'GE3') check(fields.length === 27 && Object.values(groupFields).every(yesNo));
    else check(version === 'GE2' && fields.length === 22);
    check(yesNo(captain) && yesNo(available) &&
        [id, careerId, allianceId, zoneId, bearer, recruiter, founder, year, month, day, hour].every(numeric));
    return { ...core, id, career: decodeURIComponent(career), careerId, allianceId, zoneId,
        status: zoneId === '' ? '' : zoneId === '0' ? 'Offline' : 'Online',
        zone: decodeURIComponent(zone), bearer, recruiter, captain, founder, available,
        note: decodeURIComponent(note), officer: access === 'Yes' ? decodeURIComponent(officer) : '',
        year, month, day, hour, ...groupFields };
}

// Records in saved variables may arrive out of order. Never execute saved Lua.
function parse(text, saved) {
    let lines;
    if (saved) {
        lines = Array.from(text.matchAll(/"(GE[123]\|[^"\r\n]*)"/g), m => m[1]);
    } else {
        lines = text.split(/\r?\n/).map(line => line.match(/GE[123]\|.*/)?.[0]).filter(Boolean);
        const start = lines.findLastIndex(line => /^GE[123]\|B\|/.test(line));
        check(start >= 0 && /^GE[123]\|E\|/.test(lines.at(-1)), 'The game log is incomplete.');
        lines = lines.slice(start);
    }
    const header = lines.find(line => /^GE[123]\|B\|/.test(line));
    check(header);
    const [version,,stamp,encodedGuild,size,guildId = '',access = ''] = header.split('|');
    const count = Number(size);
    check(Number.isInteger(count) && count > 0 && encodedGuild && numeric(guildId) &&
        /^\d{4}-\d\d-\d\d \d\d:\d\d:\d\d$/.test(stamp) && yesNo(access));
    const end = version + '|E|' + count;
    const rows = lines.filter(line => line.startsWith(version + '|M|'));
    check(lines.includes(end) && lines.length === rows.length + 2);
    let members;
    if (version === 'GE1') {
        members = rows.map(line => member(line.split('|').slice(2), version, access));
    } else {
        const groups = new Map();
        for (const row of rows) {
            const match = row.match(/^GE[23]\|M\|(\d+)\|(\d+)\|(\d+)\|(.*)$/);
            check(match);
            const [,key,part,total,chunk] = match;
            check(+key >= 1 && +key <= count && +part >= 1 && +part <= +total && +total <= rows.length);
            const group = groups.get(+key) || { total: +total, parts: new Map() };
            check(group.total === +total && !group.parts.has(+part));
            group.parts.set(+part, chunk);
            groups.set(+key, group);
        }
        members = Array.from(groups.values(), ({ parts, total }) => {
            check(parts.size === total);
            const data = Array.from({length: total}, (_, i) => parts.get(i + 1)).join('');
            return member(data.split('|'), version, access);
        });
    }
    check(members.length === count && new Set(members.map(m => m.name)).size === count);
    members.sort((a,b) => a.name.localeCompare(b.name, 'en'));
    return { version, guild: decodeURIComponent(encodedGuild), guildId, stamp, members, access };
}

function latest(root) {
    const base = path.join(root, 'user', 'settings', 'GLOBAL', 'GuildExport');
    const files = [path.join(root, 'logs', 'GuildExport.log'),
        path.join(base, 'SavedVariables.luau'), path.join(base, 'SavedVariables.lua')];
    const valid = [];
    for (const file of files) {
        if (!fs.existsSync(file)) continue;
        try {
            valid.push(parse(readText(file), !file.endsWith('.log')));
        } catch (error) {
            console.warn(path.basename(file) + ' - ' + error.message);
        }
    }
    if (!valid.length) throw Error('No complete roster found. Type /guildexport in game, then /reloadui and try again.');
    return valid.sort((a, b) => b.stamp.localeCompare(a.stamp))[0];
}

function baseName({guild, stamp, guildId}) {
    const safeName = guild.replace(/[<>:"/\\|?*\x00-\x1f]/g, '_').slice(0, 70);
    return 'Roster-' + safeName + (guildId ? '-' + guildId : '') + '-' + stamp.replaceAll(':', '').replace(' ', '_');
}

// Store only comparison data. Do not duplicate guild notes in the history index.
function remember(snapshot, directory, prior = history(snapshot, directory)) {
    const { guild, guildId, stamp, members } = snapshot;
    const rows = members.map(m => ({
        name: m.name, id: m.id, rankId: m.rankId, title: m.title, level: m.level,
        first: previousFor(m, prior)?.first || stamp
    }));
    const data = JSON.stringify({guild, guildId, stamp, rows});
    fs.mkdirSync(directory, {recursive:true});
    const file = path.join(directory, baseName(snapshot) + '.json');
    if (fs.existsSync(file)) {
        check(readText(file) === data, 'History already exists for this second. Capture again.');
        return;
    }
    fs.writeFileSync(file, data, {flag:'wx'});
}

function history(snapshot, directory) {
    const byId = new Map(), byName = new Map();
    if (!fs.existsSync(directory)) return {byId, byName};
    for (const file of fs.readdirSync(directory)) {
        if (!/^Roster-.*\.json$/.test(file)) continue;
        const entry = JSON.parse(readText(path.join(directory, file)));
        const same = snapshot.guildId && entry.guildId ? snapshot.guildId === entry.guildId :
            snapshot.guild === entry.guild;
        if (!same || entry.stamp >= snapshot.stamp) continue;
        for (const row of entry.rows) {
            const key = row.name.toLowerCase();
            const id = row.id && row.id !== '0' ? row.id : '';
            const map = id ? byId : byName;
            const match = map.get(id || key);
            const value = match || { first: entry.stamp, stamp: entry.stamp, last: row };
            if ((row.first || entry.stamp) < value.first) value.first = row.first || entry.stamp;
            if (entry.stamp > value.stamp) Object.assign(value, {stamp:entry.stamp, last:row});
            map.set(id || key, value);
        }
    }
    return {byId, byName};
}

function previousFor(m, history) {
    const prior = history.byId.get(m.id);
    const legacy = history.byName.get(m.name.toLowerCase());
    if (!prior) return legacy;
    return prior;
}

function csvCell(value) {
    let text = String(value ?? '');
    if (/^[\s\u0000-\u001f]*[=+@-]/.test(text)) text = "'" + text;
    return '"' + text.replaceAll('"', '""') + '"';
}

function writeCSV(snapshot, directory, historyDir = path.join(directory, '..', 'History')) {
    const prior = history(snapshot, historyDir);
    const rows = snapshot.members.map(m => describe(m, snapshot, previousFor(m, prior)));
    const headers = Object.keys(rows[0]);
    const csv = '\uFEFF' + [headers, ...rows.map(row => headers.map(h => row[h]))]
        .map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
    const base = baseName(snapshot) + '-v1.2';
    fs.mkdirSync(directory, { recursive: true });
    for (let i = 0; ; i++) {
        const file = path.join(directory, base + (i ? '-' + i : '') + '.csv');
        try {
            fs.writeFileSync(file, csv, { flag: 'wx' });
        } catch (e) {
            if (e.code !== 'EEXIST') throw e;
            if (readText(file) !== csv.slice(1)) continue;
        }
        remember(snapshot, historyDir, prior);
        return file;
    }
}

if (require.main === module) {
    try {
        const snapshot = latest(path.resolve(__dirname, '../../..'));
        if (snapshot.version === 'GE1') console.warn('Old v1.0 capture. Use /reloadui and /guildexport for the new fields.');
        if (snapshot.version === 'GE2') console.warn('v1.1 capture. Use /reloadui and /guildexport to record the five group fields.');
        const file = writeCSV(snapshot, path.join(__dirname, 'Exports'));
        console.log(snapshot.members.length + ' members captured at ' + snapshot.stamp + '\n' + file);
        const ids = new Set(snapshot.members.map(m => m.id).filter(id => id && id !== '0'));
        console.log('Character ID is column B. ' + ids.size + ' distinct non-zero IDs for ' + snapshot.members.length + ' characters.');
        if (snapshot.access === 'No') console.log('Officer note access was not confirmed. Officer notes are blank.');
        if (snapshot.access === 'Yes') console.log('Includes permitted officer notes. Keep this file private.');
    } catch (error) {
        console.error(error.message);
        process.exitCode = 1;
    }
}
module.exports = { parse, latest, writeCSV, loginTime, remember, history, previousFor };
