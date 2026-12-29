<?xml version="1.0" encoding="UTF-8"?>
<ModuleFile xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">
    <UiMod name="GuildExport" version="1.2.0" date="2026-12-29">
        <Author name="James" />
        <Description text="Type /guildexport to export all guild roster fields and permitted notes." />
        <VersionSettings gameVersion="1.4.8" windowsVersion="1.1" savedVariablesVersion="1.0" />
        <Dependencies>
            <Dependency name="LibSlash" />
        </Dependencies>
        <Files>
            <File name="GuildExport.lua" />
        </Files>
        <SavedVariables>
            <SavedVariable name="GuildExportSnapshot" global="true" />
        </SavedVariables>
        <OnInitialize><CallFunction name="GuildExport.Initialize" /></OnInitialize>
        <OnShutdown><CallFunction name="GuildExport.Shutdown" /></OnShutdown>
    </UiMod>
</ModuleFile>
