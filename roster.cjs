'use strict';

// IDs are career name IDs in the guild roster, not the 1-24 career line values.
const careers = [
    [20,'Ironbreaker','Dwarf','Tank'], [21,'Slayer','Dwarf','DPS'],
    [22,'Rune Priest','Dwarf','Healer'], [23,'Engineer','Dwarf','DPS'],
    [24,'Black Orc','Orc','Tank'], [25,'Choppa','Orc','DPS'],
    [26,'Shaman','Goblin','Healer'], [27,'Squig Herder','Goblin','DPS'],
    [60,'Witch Hunter','Empire','DPS'], [61,'Knight of the Blazing Sun','Empire','Tank'],
    [62,'Bright Wizard','Empire','DPS'], [63,'Warrior Priest','Empire','Healer'],
    [64,'Chosen','Chaos','Tank'], [65,'Marauder','Chaos','DPS'],
    [66,'Zealot','Chaos','Healer'], [67,'Magus','Chaos','DPS'],
    [100,'Swordmaster','High Elf','Tank'], [101,'Shadow Warrior','High Elf','DPS'],
    [102,'White Lion','High Elf','DPS'], [103,'Archmage','High Elf','Healer'],
    [104,'Black Guard','Dark Elf','Tank'], [105,'Witch Elf','Dark Elf','DPS'],
    [106,'Disciple of Khaine','Dark Elf','Healer'], [107,'Sorcerer','Dark Elf','DPS']
];
const normal = s => s.toLowerCase().replace(/[^a-z]/g, '');
const byName = new Map(careers.map(c => [normal(c[1]), c]));
byName.set('sorceress', byName.get('sorcerer'));
const byId = new Map(careers.map(c => [String(c[0]), c]));
const alliance = ['Hopeful', 'Initiate', 'Member', 'Officer', 'Leader'];
const bearer = ['Unknown / none', 'Available', 'Available (timed)', 'Captured', 'Claiming'];
const recruiter = ['No', 'Yes (1)', 'Yes (2)'];
const pad = n => String(n).padStart(2, '0');

function loginTime(value) {
    if (!value) return '';
    if (/^\d{4}-\d\d-\d\d( \d\d:xx)?$/.test(value)) return value;
    if (!/^\d{10}$/.test(value)) throw Error('Invalid login timestamp.');
    const d = new Date(Number(value) * 1000);
    return [d.getFullYear(), pad(d.getMonth() + 1), pad(d.getDate())].join('-') + ' ' +
        [d.getHours(), d.getMinutes(), d.getSeconds()].map(pad).join(':');
}

function activity(m, stamp) {
    const login = loginTime(m.login);
    const parts = login.match(/^(\d{4})-(\d\d)-(\d\d)(?: (\d\d))?/) || [];
    const day = date => Date.parse(date.slice(0, 10) + 'T00:00:00Z') / 86400000;
    const diff = day(stamp) - day(login);
    const days = Number.isInteger(diff) && diff >= 0 ? diff : '';
    const activity = m.status === 'Online' ? 'Active' : days === '' ? 'Unknown' :
        days <= 7 ? 'Active' : days <= 30 ? 'Inactive' : 'Dormant';
    const component = (field, index) => login ? (m[field] || parts[index] || '') : '';
    return {
        'Last logon timestamp (Unix)': /^\d+$/.test(m.login) ? m.login : '',
        'Last logon year': component('year', 1), 'Last logon month': component('month', 2),
        'Last logon day': component('day', 3), 'Last logon hour': component('hour', 4),
        'Days since last login': days, 'Weeks since last login': days === '' ? '' : (days / 7).toFixed(1),
        'Activity': activity
    };
}

function describe(m, snapshot, previous) {
    const c = byName.get(normal(m.career || '')) || byId.get(m.careerId);
    const rankText = r => r.title || (r.rankId ? 'Rank ' + r.rankId : '');
    const old = previous?.last;
    const changed = (a,b) => a && b && a !== b ? a + ' -> ' + b : '';
    let rankChange = old ? changed(rankText(old), rankText(m)) : '';
    if (old?.rankId && m.rankId) {
        rankChange = old.rankId === m.rankId ? '' : rankChange || changed(old.rankId, m.rankId);
    }
    return {
        'Character': m.name, 'Character ID': m.id, 'Guild rank': m.title, 'Guild rank ID': m.rankId,
        'Character level': m.level, 'Last logon (local)': loginTime(m.login),
        'Status': m.status, 'Guild': snapshot.guild, 'Captured (local)': snapshot.stamp,
        'Guild ID': snapshot.guildId, 'Class': m.career || c?.[1], 'Class ID': m.careerId,
        'Archetype': c?.[3], 'Race': c?.[2], 'Alliance rank': alliance[m.allianceId],
        'Alliance rank ID': m.allianceId, 'Zone ID': m.zoneId, 'Current zone': m.zone,
        'Available for warband': m.available, 'In party': m.inParty, 'In warband': m.inWarband,
        'Open group': m.openParty, 'Guild-only group': m.guildParty, 'Alliance-only group': m.allianceParty,
        ...activity(m, snapshot.stamp),
        'Standard bearer status': bearer[m.bearer] ?? m.bearer, 'Standard bearer ID': m.bearer,
        'Recruiter status': recruiter[m.recruiter] ?? m.recruiter, 'Recruiter ID': m.recruiter,
        'Realm captain': m.captain, 'Founder (raw)': m.founder,
        'Public notes': m.note, 'Officer notes': m.officer, 'Officer notes access': snapshot.access,
        'First observed in guild': previous?.first || snapshot.stamp,
        'Guild rank change': rankChange, 'Character level change': changed(old?.level, m.level)
    };
}
module.exports = { describe, loginTime, careers };
