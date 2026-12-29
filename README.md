# GuildExport 1.2.0

Export your current character's entire guild roster as a local, Excel-compatible CSV. One row represents one character, including offline members. The addon runs on demand and never sends the roster to chat channels or external services.

## Capture and convert

1. Put GuildExport in Interface\AddOns. Keep LibSlash enabled. The converter needs Node.js 20 or later and no npm packages.
2. Restart RoR or type /reloadui. Check for the GuildExport v1.2.0 ready message.
3. Open the guild roster and wait for the list to populate. Type /guildexport and check the count and time in the local chat message.
4. Double-click Export-Roster.cmd in Interface\AddOns\GuildExport. Open the dated CSV in Exports and check the capture time. Keep files containing officer notes private.

For subsequent exports, repeat steps 3 and 4. Convert each snapshot before capturing another. The game keeps the latest capture, while the converter preserves dated CSVs. The converter also reads 1.0 and 1.1 captures. Version 1.0 omitted character IDs. Version 1.1 omitted the five group flags. Unavailable values stay blank. Capture again after upgrading to collect the new fields.

## Reading the 44 columns

The CSV covers all 25 documented fields from GetGuildMemberData plus guild information, readable labels, calculated fields and history. Look for the -v1.2.csv suffix. The converter reports the number of distinct, non-zero character IDs.

- Column A contains the character name and column B contains Character ID (memberID). Guild ID identifies the guild. Character details also include class, class ID, level, guild rank and its ID, alliance rank and its ID, guild name, race and archetype. The class determines the usual Tank, Healer or DPS archetype. Actual builds may differ. Race uses Empire and Chaos for the human factions, and distinguishes Orc and Goblin.
- Login fields include local time, Unix seconds, year, month, day and hour. A partial time such as 14:xx means the client only supplied the hour. Blank means unavailable. Status, zone name, zone ID and capture time describe the snapshot. Zone ID 0 means offline.
- Days are local calendar days between login and capture. Weeks equal days divided by seven, rounded to one decimal. Active means online or 0–7 days, Inactive means 8–30 days and Dormant means 31 or more. Missing or future dates are Unknown unless the member is online.
- In party and In warband record membership. Open group, Guild-only group and Alliance-only group describe who can join. Yes and No are explicit values. Blanks indicate missing information.
- Available for warband means online and outside a party or warband. This cannot tell whether the player wants an invitation. A blank means group status was unavailable.
- Responsibilities include standard bearer and recruiter labels with their numeric codes, realm captain and the raw founder value. The meaning of the founder code is unconfirmed.
- Public and officer notes preserve punctuation and line breaks. The officer notes access column indicates whether the addon could confirm permission to read them. If it could not, it skips officer text entirely. The converter prefixes formula-like text with an apostrophe for Excel.
- First observed in guild is the earliest captured time on record. The actual joining date is unavailable. Guild rank and character level changes compare with the previous converted observation of that character in the guild. Blank means unchanged or no prior value. A guild rank title rename alone does not count as a promotion or demotion.

## History and privacy

Keep the History folder when updating. Each converted snapshot has a local JSON file containing the guild, time, character names, IDs, levels, ranks and first observation times. Comparisons use guild and character IDs when available. Older 1.0 captures rely on name matches, which can miss renames or confuse reused names. History excludes notes.

The latest game log (logs\GuildExport.log), the saved snapshot in user\settings\GLOBAL\GuildExport and the CSVs may contain officer notes. These files are local and unencrypted. Exclude Exports, History, logs and saved variables when sharing the addon.

## Troubleshooting

- If the command is unknown, enable LibSlash and GuildExport in the Add-Ons window and restart RoR.
- If the converter reports a missing, incomplete or old capture, type /guildexport and then /reloadui. Run the converter again. It checks the game log, SavedVariables.luau and SavedVariables.lua and uses the newest complete snapshot.
- If Excel shows one column, import the file as UTF-8 with a comma delimiter. For long notes, enable Wrap Text.

