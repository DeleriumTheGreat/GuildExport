GuildExport = {}
local registered = false
local logName = "GuildExportRoster"

local function say(message)
    EA_ChatWindow.Print(towstring("[GuildExport] " .. message))
end

local function text(value)
    if type(value) == "wstring" then value = WStringToString(value) end
    return tostring(value or "")
end

local function clean(value)
    return (text(value):gsub("%^.*$", ""):gsub("^%s+", ""):gsub("%s+$", ""))
end

-- Use the same ASCII records for the game log and the saved-variable fallback.
local function encode(value)
    return (value:gsub("([^a-zA-Z0-9_%-%.])", function(c)
        return string.format("%%%02X", string.byte(c))
    end))
end

local function capturedAt()
    local d, t = GetTodaysDate(), GetComputerTime()
    return string.format("%04d-%02d-%02d %02d:%02d:%02d",
        d.todaysYear, d.todaysMonth, d.todaysDay,
        math.floor(t / 3600) % 24, math.floor(t / 60) % 60, math.floor(t) % 60)
end

local function lastLogin(member)
    local seconds = tonumber(member.lastLogin)
    if seconds and seconds >= 1199145600 and seconds < 4102444800 then
        return string.format("%.0f", seconds)
    end
    -- Some clients may only supply calendar fields. Preserve their precision.
    local y, m, d, h = tonumber(member.lastLoginNumberYear), tonumber(member.lastLoginNumberMonth),
        tonumber(member.lastLoginNumberDay), tonumber(member.lastLoginNumberHour24)
    if y and y >= 2008 and y < 2100 and m and m >= 1 and m <= 12 and d and d >= 1 and d <= 31 then
        local date = string.format("%04d-%02d-%02d", y, m, d)
        if h and h >= 0 and h < 24 then return date .. string.format(" %02d:xx", h) end
        return date
    end
    return ""
end

local function number(value)
    if tonumber(value) then return string.format("%.0f", tonumber(value)) end
    return ""
end

local function flag(value)
    if value == true or value == 1 then return "Yes" end
    if value == false or value == 0 then return "No" end
    return ""
end

local function officerAccess(members, ranks)
    local permissions = SystemData and (SystemData.GuildPermissons or SystemData.GuildPermissions)
    local key = permissions and permissions.READ_OFFICER_NOTE
    if not key then return false end
    if GuildWindowTabAdmin and GuildWindowTabAdmin.GetGuildCommandPermissionForPlayer then
        local ok, allowed = pcall(GuildWindowTabAdmin.GetGuildCommandPermissionForPlayer, key)
        if ok and allowed ~= nil then return allowed == true or allowed == 1 end
    end
    local player = clean(GameData.Player and GameData.Player.name):lower()
    for _, m in pairs(members) do
        if player ~= "" and clean(m.name):lower() == player then
            local rank = ranks[m.statusNumber]
            return rank and (rank[key] == true or rank[key] == 1)
        end
    end
    return false
end

-- Split long notes across bounded ASCII records. Reassemble before decoding UTF-8.
local function appendMember(lines, index, fields)
    local data = table.concat(fields, "|")
    local total = math.ceil(#data / 440)
    for part = 1, total do
        local chunk = data:sub((part - 1) * 440 + 1, part * 440)
        lines[#lines + 1] = table.concat({"GE3", "M", tostring(index), tostring(part), tostring(total), chunk}, "|")
    end
end

local function writeLog(lines)
    TextLogCreate(logName, 16)
    TextLogSetIncrementalSaving(logName, true, towstring("logs/GuildExport.log"))
    if TextLogGetIncrementalSaving and not TextLogGetIncrementalSaving(logName) then return false end
    for i = 1, #lines do TextLogAddEntry(logName, 0, towstring(lines[i])) end
    return true
end

function GuildExport.Capture()
    local guild = GameData.Guild or {}
    local guildName = clean(guild.m_GuildName)
    if guild.m_GuildID == 0 or guildName == "" then
        say("No guild loaded. Log in on a guild member and open the guild roster first.")
        return
    end
    local members = GetGuildMemberData()
    if type(members) ~= "table" or not next(members) then
        say("Roster unavailable. Open the Guild window, wait for the list and try again.")
        return
    end
    local ranks = {}
    if GetGuildPermissionData then
        for i, rank in pairs(GetGuildPermissionData() or {}) do
            ranks[rank.rankID or (i - 1)] = rank
        end
    end
    local canRead = officerAccess(members, ranks)
    local lines, seen, zones, count = {}, {}, {}, 0
    for _, member in pairs(members) do
        local name = clean(member.name)
        if name == "" or seen[name] then
            say("Roster still loading. Wait for the full list and try again.")
            return
        end
        seen[name] = true
        local title = clean(member.titleString)
        local rank = ranks[member.statusNumber]
        if title == "" and rank then title = clean(rank.rankTitle) end
        local zone = tonumber(member.zoneID)
        if zone and zone > 0 and zones[zone] == nil and GetZoneName then
            local ok, label = pcall(GetZoneName, zone)
            zones[zone] = ok and clean(label) or ""
        end
        local party, warband = flag(member.inParty), flag(member.inWarband)
        local available = ""
        if zone == 0 or party == "Yes" or warband == "Yes" then
            available = "No"
        elseif zone and zone > 0 and party == "No" and warband == "No" then
            available = "Yes"
        end
        count = count + 1
        appendMember(lines, count, {
            encode(name), encode(title), number(member.statusNumber), number(member.rank),
            lastLogin(member), number(member.memberID), encode(clean(member.careerString)),
            number(member.careerID), number(member.rankInAlliance), number(zone),
            encode(zones[zone] or ""), number(member.bearerStatus), number(member.recruiterStatus),
            flag(member.isRealmCaptain), number(member.founder), available,
            encode(text(member.note)), canRead and encode(text(member.onote)) or "",
            number(member.lastLoginNumberYear), number(member.lastLoginNumberMonth),
            number(member.lastLoginNumberDay), number(member.lastLoginNumberHour24),
            party, warband, flag(member.openParty), flag(member.guildParty), flag(member.allianceParty)
        })
    end
    local stamp = capturedAt()
    table.insert(lines, 1, table.concat({"GE3", "B", stamp, encode(guildName), tostring(count),
        number(guild.m_GuildID), canRead and "Yes" or "No"}, "|"))
    lines[#lines + 1] = "GE3|E|" .. count
    GuildExportSnapshot = lines
    local ok, written = pcall(writeLog, lines)
    if TextLogDestroy then pcall(TextLogDestroy, logName) end
    say("Captured " .. count .. " members of " .. guildName .. " at " .. stamp .. ".")
    if not canRead then say("Officer notes omitted. Read permission could not be confirmed.") end
    if ok and written then
        say("Run Export-Roster.cmd in Interface/AddOns/GuildExport to create your CSV.")
    else
        say("Log unavailable. Type /reloadui to save, then run Export-Roster.cmd.")
    end
end

function GuildExport.Initialize()
    registered = LibSlash.RegisterSlashCmd("guildexport", GuildExport.Capture)
    if registered then say("v1.2.0 ready. Type /guildexport to capture your roster.") end
end

function GuildExport.Shutdown()
    if registered then LibSlash.UnregisterSlashCmd("guildexport") end
    registered = false
end
