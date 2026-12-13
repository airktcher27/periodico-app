--[[
Periódico · plugin de KOReader (probado con la versión 2026.07).

Cuando el lector se conecta al wifi (o al despertar con wifi), baja la edición del día de la rama
"ediciones" de tu repo privado periodico-datos y la deja en la carpeta del periódico.
Antes de bajar, manda a periodico-datos (lector.json) lo que subrayaste en los periódicos y las palabras
que buscaste en el diccionario: el generador las lleva a Paideia y al repaso del día siguiente.

El token se guarda en la configuración de KOReader (settings.reader.lua) y solo necesita
"Contents: Read and write" sobre periodico-datos.
]]

local DataStorage = require("datastorage")
local Device = require("device")
local DocSettings = require("docsettings")
local InfoMessage = require("ui/widget/infomessage")
local MultiInputDialog = require("ui/widget/multiinputdialog")
local NetworkMgr = require("ui/network/manager")
local Notification = require("ui/widget/notification")
local SpinWidget = require("ui/widget/spinwidget")
local UIManager = require("ui/uimanager")
local WidgetContainer = require("ui/widget/container/widgetcontainer")
local logger = require("logger")
local lfs = require("libs/libkoreader-lfs")
local socketutil = require("socketutil")
local T = require("ffi/util").template
local _ = require("gettext")

local VERSION = "0.1.2"
local API = "https://api.github.com/repos/"
local PATRON = "^Periodico%-(%d%d%d%d%-%d%d%-%d%d)%.epub$"

local Periodico = WidgetContainer:extend{
    name = "periodico",
    is_doc_only = false,
}

-- ---------- ajustes ----------
local function carpetaPorDefecto()
    local home = G_reader_settings:readSetting("home_dir") or Device.home_dir or DataStorage:getDataDir()
    return home .. "/Periódico"
end

function Periodico:ajustes()
    local a = G_reader_settings:readSetting("periodico") or {}
    if a.repo == nil then a.repo = "periodico-datos" end
    if a.carpeta == nil or a.carpeta == "" then a.carpeta = carpetaPorDefecto() end
    if a.auto == nil then a.auto = true end
    if a.abrir == nil then a.abrir = false end
    if a.guardar == nil then a.guardar = 7 end
    return a
end

local function json() return require("json") end

-- La página del periódico arma el plugin con un configuracion.json (usuario, repo y token) para no
-- tener que escribir el token en el lector. Se toma una vez y se borra.
local CARPETA_PLUGIN = (debug.getinfo(1, "S").source or ""):match("^@(.+)/[^/]+$")
function Periodico:tomarConfiguracion()
    local dir = self.path or CARPETA_PLUGIN
    if not dir then return end
    local ruta = dir .. "/configuracion.json"
    local f = io.open(ruta, "r")
    if not f then return end
    local texto = f:read("*a")
    f:close()
    local ok, c = pcall(json().decode, texto)
    if ok and type(c) == "table" and type(c.dueno) == "string" and type(c.token) == "string" and c.token ~= "" then
        local a = self:ajustes()
        a.dueno, a.token = c.dueno, c.token
        if type(c.repo) == "string" and c.repo ~= "" then a.repo = c.repo end
        self:guardarAjustes(a)
    end
    os.remove(ruta)
end

function Periodico:guardarAjustes(a)
    G_reader_settings:saveSetting("periodico", a)
    G_reader_settings:flush()
end

function Periodico:configurado()
    local a = self:ajustes()
    return a.dueno and a.dueno ~= "" and a.token and a.token ~= ""
end

-- ---------- red ----------

-- Pedido a la API de GitHub. destino = ruta de archivo para guardar el cuerpo (si no, se devuelve).
function Periodico:pedir(metodo, ruta, opciones)
    opciones = opciones or {}
    local http = require("socket.http")
    local ltn12 = require("ltn12")
    local socket = require("socket")
    local a = self:ajustes()
    local headers = {
        ["Authorization"] = "Bearer " .. a.token,
        ["Accept"] = opciones.crudo and "application/vnd.github.raw+json" or "application/vnd.github+json",
        ["X-GitHub-Api-Version"] = "2022-11-28",
        ["User-Agent"] = "KOReader-Periodico/" .. VERSION,
    }
    local cuerpo = {}
    local sink, archivo
    if opciones.destino then
        archivo = io.open(opciones.destino, "wb")
        if not archivo then return nil, "no pude escribir en la carpeta" end
        sink = ltn12.sink.file(archivo)
    else
        sink = ltn12.sink.table(cuerpo)
    end
    local source
    if opciones.enviar then
        headers["Content-Type"] = "application/json"
        headers["Content-Length"] = tostring(#opciones.enviar)
        source = ltn12.source.string(opciones.enviar)
    end
    socketutil:set_timeout(socketutil.FILE_BLOCK_TIMEOUT, socketutil.FILE_TOTAL_TIMEOUT)
    local ok, codigo = pcall(function()
        return socket.skip(1, http.request{
            url = API .. a.dueno .. "/" .. a.repo .. ruta,
            method = metodo,
            headers = headers,
            sink = sink,
            source = source,
        })
    end)
    socketutil:reset_timeout()
    if not ok then
        if opciones.destino then os.remove(opciones.destino) end
        return nil, "sin conexión"
    end
    if codigo ~= 200 and codigo ~= 201 then
        if opciones.destino then os.remove(opciones.destino) end
        if codigo == 401 then return nil, "el token no es válido o venció", codigo end
        if codigo == 403 then return nil, "el token no tiene permiso sobre " .. a.repo, codigo end
        if codigo == 404 then return nil, "no encontré " .. a.repo .. " o la edición todavía no existe", codigo end
        return nil, "GitHub respondió " .. tostring(codigo), codigo
    end
    if opciones.destino then return true end
    return table.concat(cuerpo)
end

-- ---------- ediciones en la carpeta ----------
function Periodico:ediciones()
    local a = self:ajustes()
    local lista = {}
    if lfs.attributes(a.carpeta, "mode") ~= "directory" then return lista end
    for f in lfs.dir(a.carpeta) do
        local fecha = f:match(PATRON)
        if fecha then table.insert(lista, { fecha = fecha, ruta = a.carpeta .. "/" .. f }) end
    end
    table.sort(lista, function(x, y) return x.fecha > y.fecha end)
    return lista
end

function Periodico:deHoy()
    local hoy = os.date("%Y-%m-%d")
    for _, e in ipairs(self:ediciones()) do
        if e.fecha == hoy then return e end
    end
end

-- ---------- lo que vuelve: subrayados y palabras ----------
-- Los subrayados guardados en un archivo de edición (sin contar el abierto: ese va desde la pantalla).
local function subrayadosDe(ruta, fecha)
    local salida = {}
    local ok, ds = pcall(DocSettings.open, DocSettings, ruta)
    local anotaciones = ok and ds and ds:readSetting("annotations") or {}
    for _, x in ipairs(anotaciones) do
        -- Los marcadores no tienen "drawer": solo van los subrayados.
        if x.drawer and x.text and x.text ~= "" then
            table.insert(salida, {
                edicion = fecha, texto = x.text, nota = x.note, color = x.color,
                capitulo = x.chapter, fecha = x.datetime, pagina = x.pageno,
            })
        end
    end
    return salida
end

function Periodico:subrayados()
    local salida = {}
    local abierto = self.ui and self.ui.document and self.ui.document.file
    for _, e in ipairs(self:ediciones()) do
        local lista
        if abierto == e.ruta and self.ui.annotation then
            lista = {}
            for _, x in ipairs(self.ui.annotation.annotations or {}) do
                if x.drawer and x.text and x.text ~= "" then
                    table.insert(lista, {
                        edicion = e.fecha, texto = x.text, nota = x.note, color = x.color,
                        capitulo = x.chapter, fecha = x.datetime, pagina = x.pageno,
                    })
                end
            end
        else
            lista = subrayadosDe(e.ruta, e.fecha)
        end
        for _, s in ipairs(lista) do table.insert(salida, s) end
    end
    -- Los de una edición que se reemplazó por la nueva del mismo día (se guardan 14 días).
    local limite = os.date("%Y-%m-%d", os.time() - 14 * 86400)
    for _, s in ipairs(self:ajustes().guardados or {}) do
        if type(s) == "table" and s.edicion and s.edicion >= limite then table.insert(salida, s) end
    end
    return salida
end

function Periodico:vocabulario()
    local ruta = DataStorage:getSettingsDir() .. "/vocabulary_builder.sqlite3"
    if lfs.attributes(ruta, "mode") ~= "file" then return {} end
    local ok, lista = pcall(function()
        local SQ3 = require("lua-ljsqlite3/init")
        local conn = SQ3.open(ruta)
        local r = conn:exec([[SELECT word, create_time, due_time, review_count, prev_context, next_context, title.name AS libro
            FROM vocabulary LEFT JOIN title ON title_id = title.id ORDER BY create_time DESC LIMIT 400;]])
        conn:close()
        local out = {}
        if r and r.word then
            for i = 1, #r.word do
                table.insert(out, {
                    palabra = r.word[i], libro = r.libro and r.libro[i] or "",
                    creada = tonumber(r.create_time[i]), vence = tonumber(r.due_time[i]), repasos = tonumber(r.review_count[i]),
                    antes = r.prev_context and r.prev_context[i] or "", despues = r.next_context and r.next_context[i] or "",
                })
            end
        end
        return out
    end)
    if not ok then logger.warn("Periódico: no pude leer el vocabulario", lista) return {} end
    return lista
end

-- Huella del contenido (sin la hora de envío): cambia si cambia cualquier subrayado, nota o palabra,
-- aunque el texto mida lo mismo.
local function huella(s)
    local h1, h2 = 5381, 0
    for i = 1, #s do
        local c = s:byte(i)
        h1 = (h1 * 33 + c) % 4294967296
        h2 = (h2 * 31 + c) % 2147483647
    end
    return #s .. ":" .. h1 .. ":" .. h2
end

function Periodico:mandar(silencioso)
    local paquete = {
        v = 1, version = VERSION,
        subrayados = self:subrayados(), vocabulario = self:vocabulario(),
    }
    local marca = huella(json().encode(paquete))
    paquete.enviado = os.time()
    local texto = json().encode(paquete)
    local a = self:ajustes()
    if a.ultimoEnvio == marca and silencioso then
        return true -- nada nuevo desde el último envío
    end
    local sha
    local actual = self:pedir("GET", "/contents/lector.json?ref=main")
    if actual then
        local okj, info = pcall(json().decode, actual)
        if okj and type(info) == "table" then sha = info.sha end
    end
    local cuerpo = { message = "Desde el lector", content = require("mime").b64(texto), branch = "main", sha = sha }
    local ok, err = self:pedir("PUT", "/contents/lector.json", { enviar = json().encode(cuerpo) })
    if not ok then return nil, err end
    a.ultimoEnvio = marca
    self:guardarAjustes(a)
    if not silencioso then
        Notification:notify(T(_("Mandé %1 subrayados y %2 palabras."), #paquete.subrayados, #paquete.vocabulario))
    end
    return true
end

-- ---------- bajar ----------
function Periodico:limpiar()
    local a = self:ajustes()
    local abierto = self.ui and self.ui.document and self.ui.document.file
    for i, e in ipairs(self:ediciones()) do
        if i > a.guardar and e.ruta ~= abierto then
            pcall(function() DocSettings:open(e.ruta):purge() end)
            os.remove(e.ruta)
        end
    end
end

function Periodico:bajar(manual)
    if self.trabajando then return end
    if not self:configurado() then
        if manual then self:configurar() end
        return
    end
    self.trabajando = true
    local ok, err = pcall(function()
        local a = self:ajustes()
        -- 1. Lo de vuelta primero (así no se pierde nada al borrar ediciones viejas).
        local listoEnvio, okEnvio, errEnvio = pcall(self.mandar, self, true)
        if not listoEnvio then okEnvio, errEnvio = nil, okEnvio end
        if not okEnvio then logger.warn("Periódico: no se mandaron los subrayados; no borro ediciones viejas", errEnvio) end
        -- 2. ¿Qué edición hay?
        local info, e = self:pedir("GET", "/contents/hoy.json?ref=ediciones", { crudo = true })
        if not info then error(e, 0) end
        local okj, hoy = pcall(json().decode, info)
        if not okj or type(hoy) ~= "table" or not hoy.nombre or not hoy.nombre:match(PATRON) then error("hoy.json no se entiende", 0) end
        lfs.mkdir(a.carpeta)
        local ruta = a.carpeta .. "/" .. hoy.nombre
        local existe = lfs.attributes(ruta, "mode") == "file"
        local yaEsta = existe and lfs.attributes(ruta, "size") == hoy.bytes
            and (not hoy.sha or not a.sha or a.ultima ~= hoy.fecha or a.sha == hoy.sha)
        a.revisado = os.time()
        local reemplaza = existe and not yaEsta
        if reemplaza then
            -- Hay una edición más nueva de hoy (la del horario después de una hecha a mano).
            local abierto = self.ui and self.ui.document and self.ui.document.file
            if abierto == ruta then
                self:guardarAjustes(a)
                if manual then UIManager:show(InfoMessage:new{ text = _("Hay una versión más nueva del periódico de hoy. Ciérralo y vuelve a bajarlo para tenerla.") }) end
                return
            end
            if not okEnvio then
                -- Sus subrayados todavía no llegaron a GitHub: no la toco hasta que se puedan mandar.
                self:guardarAjustes(a)
                if manual then UIManager:show(InfoMessage:new{ text = _("Hay una versión más nueva del periódico de hoy, pero no pude mandar tus subrayados; la bajo cuando se puedan mandar.") }) end
                return
            end
        end
        if not yaEsta then
            local temporal = ruta .. ".parcial"
            local listo, e2 = self:pedir("GET", "/contents/hoy.epub?ref=ediciones", { crudo = true, destino = temporal })
            if not listo then error(e2, 0) end
            if hoy.bytes and lfs.attributes(temporal, "size") ~= hoy.bytes then
                os.remove(temporal)
                error("la descarga quedó incompleta", 0)
            end
            if reemplaza then
                -- Lo subrayado en la versión anterior se sigue mandando, y sus marcas no quedan corridas en la nueva.
                local limite = os.date("%Y-%m-%d", os.time() - 14 * 86400)
                local guardados = {}
                for _, s in ipairs(a.guardados or {}) do
                    if type(s) == "table" and s.edicion and s.edicion >= limite then table.insert(guardados, s) end
                end
                for _, s in ipairs(subrayadosDe(ruta, hoy.fecha)) do table.insert(guardados, s) end
                a.guardados = guardados
                pcall(function() DocSettings:open(ruta):purge() end)
            end
            os.remove(ruta)
            os.rename(temporal, ruta)
        end
        a.ultima = hoy.fecha
        a.sha = hoy.sha
        -- false solo si la página dice que fue hecha a mano; las de antes (sin el dato) cuentan como del horario.
        a.programada = hoy.programada ~= false
        self:guardarAjustes(a)
        -- Si no se pudieron mandar los subrayados, no borro ediciones viejas: ahí siguen guardados.
        if okEnvio then self:limpiar() end
        self:refrescarExplorador()
        if not yaEsta then
            if a.abrir or manual then
                self:abrir(ruta)
            elseif reemplaza then
                Notification:notify(_("El periódico de hoy se actualizó con lo de esta mañana."))
            else
                Notification:notify(T(_("Llegó el periódico N.º %1."), hoy.numero or "?"))
            end
        elseif manual then
            Notification:notify(_("Ya tienes el periódico de hoy."))
        end
    end)
    self.trabajando = false
    if not ok then
        logger.warn("Periódico:", err)
        if manual then UIManager:show(InfoMessage:new{ text = T(_("No pude bajar el periódico: %1."), tostring(err)) }) end
    end
end

function Periodico:abrir(ruta)
    local ReaderUI = require("apps/reader/readerui")
    if self.ui and self.ui.document then
        if self.ui.document.file ~= ruta then self.ui:switchDocument(ruta) end
    else
        ReaderUI:showReader(ruta)
    end
end

function Periodico:refrescarExplorador()
    local FileManager = require("apps/filemanager/filemanager")
    if FileManager.instance and FileManager.instance.file_chooser then
        pcall(function() FileManager.instance.file_chooser:refreshPath() end)
    end
end

-- Automático: con wifi, una vez al día (y no antes de las 5 de la mañana, cuando ya está hecho).
-- Si la de hoy la hiciste a mano, sigue mirando (cada 20 minutos como mucho) hasta que llegue la del horario.
function Periodico:quizasBajar()
    local a = self:ajustes()
    if not a.auto or not self:configurado() or self.trabajando then return end
    if tonumber(os.date("%H")) < 5 then return end
    if a.ultima == os.date("%Y-%m-%d") and self:deHoy() then
        if a.programada ~= false then return end
        if a.revisado and os.time() - a.revisado < 20 * 60 then return end
    end
    UIManager:scheduleIn(3, function()
        if NetworkMgr:isOnline() then self:bajar(false) end
    end)
end

function Periodico:onNetworkConnected() self:quizasBajar() end
function Periodico:onResume() if NetworkMgr:isOnline() then self:quizasBajar() end end

-- Al cerrar un periódico con wifi, sus subrayados viajan enseguida.
function Periodico:onCloseDocument()
    local archivo = self.ui and self.ui.document and self.ui.document.file
    if archivo and archivo:match("Periodico%-%d%d%d%d%-%d%d%-%d%d%.epub$") and self:configurado() then
        UIManager:scheduleIn(1, function()
            if NetworkMgr:isOnline() then
                pcall(function() self:mandar(true) end)
                -- Por si mientras lo leías llegó una versión más nueva del de hoy.
                self:quizasBajar()
            end
        end)
    end
end

-- ---------- menú ----------
function Periodico:init()
    self.ui.menu:registerToMainMenu(self)
    local okc, errc = pcall(self.tomarConfiguracion, self)
    if not okc then logger.warn("Periódico:", errc) end
    if not Periodico.revisado then
        Periodico.revisado = true
        UIManager:scheduleIn(15, function() if NetworkMgr:isOnline() then self:quizasBajar() end end)
    end
end

function Periodico:configurar()
    local a = self:ajustes()
    local dialogo
    dialogo = MultiInputDialog:new{
        title = _("Periódico"),
        fields = {
            { description = _("Tu usuario de GitHub"), text = a.dueno or "", hint = "usuario" },
            { description = _("Repositorio de datos"), text = a.repo or "periodico-datos", hint = "periodico-datos" },
            { description = _("Token (Contents: Read and write sobre ese repo)"), text = a.token or "", hint = "github_pat_…", text_type = "password" },
            { description = _("Carpeta del periódico (fuera de tu carpeta de lecturas)"), text = a.carpeta, hint = carpetaPorDefecto() },
        },
        buttons = {{
            { text = _("Cancelar"), id = "close", callback = function() UIManager:close(dialogo) end },
            { text = _("Guardar"), is_enter_default = true, callback = function()
                local f = dialogo:getFields()
                a.dueno = (f[1] or ""):gsub("%s", "")
                a.repo = (f[2] or ""):gsub("%s", "")
                if a.repo == "" then a.repo = "periodico-datos" end
                a.token = (f[3] or ""):gsub("%s", "")
                a.carpeta = (f[4] or ""):gsub("/+$", "")
                if a.carpeta == "" then a.carpeta = carpetaPorDefecto() end
                self:guardarAjustes(a)
                UIManager:close(dialogo)
                NetworkMgr:runWhenOnline(function() self:bajar(true) end)
            end },
        }},
    }
    UIManager:show(dialogo)
    dialogo:onShowKeyboard()
end

function Periodico:addToMainMenu(menu_items)
    menu_items.periodico = {
        text = _("Periódico"),
        sorting_hint = "more_tools",
        sub_item_table_func = function()
            local a = self:ajustes()
            return {
                {
                    text_func = function()
                        local e = self:deHoy() or self:ediciones()[1]
                        if not e then return _("Todavía no hay ninguno") end
                        if e.fecha == os.date("%Y-%m-%d") then return _("Abrir el de hoy") end
                        return T(_("Abrir el del %1"), e.fecha)
                    end,
                    enabled_func = function() return self:ediciones()[1] ~= nil end,
                    callback = function() local e = self:deHoy() or self:ediciones()[1] if e then self:abrir(e.ruta) end end,
                },
                {
                    text = _("Bajar ahora"),
                    callback = function() NetworkMgr:runWhenOnline(function() self:bajar(true) end) end,
                },
                {
                    text = _("Mandar subrayados y palabras"),
                    enabled_func = function() return self:configurado() end,
                    callback = function()
                        NetworkMgr:runWhenOnline(function()
                            local ok, err = self:mandar(false)
                            if not ok then UIManager:show(InfoMessage:new{ text = T(_("No se mandaron: %1."), tostring(err)) }) end
                        end)
                    end,
                    separator = true,
                },
                {
                    text = _("Bajarlo solo al conectar el wifi"),
                    checked_func = function() return self:ajustes().auto end,
                    callback = function() local x = self:ajustes() x.auto = not x.auto self:guardarAjustes(x) end,
                },
                {
                    text = _("Abrirlo apenas llegue"),
                    checked_func = function() return self:ajustes().abrir end,
                    callback = function() local x = self:ajustes() x.abrir = not x.abrir self:guardarAjustes(x) end,
                },
                {
                    text_func = function() return T(_("Guardar las últimas %1 ediciones"), self:ajustes().guardar) end,
                    keep_menu_open = true,
                    callback = function(menu)
                        UIManager:show(SpinWidget:new{
                            title_text = _("Ediciones que se guardan"),
                            value = self:ajustes().guardar, value_min = 1, value_max = 60,
                            callback = function(spin)
                                local x = self:ajustes() x.guardar = spin.value self:guardarAjustes(x)
                                if menu then menu:updateItems() end
                            end,
                        })
                    end,
                },
                {
                    text = _("Configurar GitHub y carpeta"),
                    callback = function() self:configurar() end,
                    separator = true,
                },
                {
                    text_func = function()
                        local x = self:ajustes()
                        return x.ultima and T(_("Última edición bajada: %1"), x.ultima) or T(_("Versión %1"), VERSION)
                    end,
                    enabled = false,
                },
            }
        end,
    }
end

return Periodico
