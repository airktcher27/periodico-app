-- Prueba del plugin de KOReader con un KOReader de mentira (correr con: luajit pruebas/plugin_prueba.lua).
-- Simula GitHub, la carpeta del lector, los subrayados guardados y el vocabulario.
local DIR = os.tmpname() os.remove(DIR) os.execute("mkdir -p '" .. DIR .. "/Periódico'")
local carpeta = DIR .. "/Periódico"

-- ---------- JSON mínimo ----------
local function encode(v)
  local t = type(v)
  if t == "nil" then return "null" end
  if t == "boolean" or t == "number" then return tostring(v) end
  if t == "string" then return '"' .. v:gsub('[%c"\\]', function(c) return string.format("\\u%04x", c:byte()) end) .. '"' end
  if #v > 0 or next(v) == nil then
    local p = {} for _, x in ipairs(v) do p[#p + 1] = encode(x) end return "[" .. table.concat(p, ",") .. "]"
  end
  local p = {} for k, x in pairs(v) do p[#p + 1] = encode(tostring(k)) .. ":" .. encode(x) end return "{" .. table.concat(p, ",") .. "}"
end
local function decode(s)
  local i = 1
  local function ws() i = s:find("[^%s]", i) or #s + 1 end
  local valor
  local function cadena()
    local j, out = i + 1, {}
    while true do
      local c = s:sub(j, j)
      if c == '"' then i = j + 1 return table.concat(out) end
      if c == "\\" then
        local n = s:sub(j + 1, j + 1)
        if n == "u" then out[#out + 1] = string.char(tonumber(s:sub(j + 2, j + 5), 16) % 256) j = j + 6
        else out[#out + 1] = ({ n = "\n", t = "\t" })[n] or n j = j + 2 end
      else out[#out + 1] = c j = j + 1 end
    end
  end
  function valor()
    ws()
    local c = s:sub(i, i)
    if c == "{" then
      local o = {} i = i + 1 ws()
      if s:sub(i, i) == "}" then i = i + 1 return o end
      while true do ws() local k = cadena() ws() i = i + 1 o[k] = valor() ws() local d = s:sub(i, i) i = i + 1 if d == "}" then return o end end
    elseif c == "[" then
      local a = {} i = i + 1 ws()
      if s:sub(i, i) == "]" then i = i + 1 return a end
      while true do a[#a + 1] = valor() ws() local d = s:sub(i, i) i = i + 1 if d == "]" then return a end end
    elseif c == '"' then return cadena()
    elseif s:sub(i, i + 3) == "true" then i = i + 4 return true
    elseif s:sub(i, i + 4) == "false" then i = i + 5 return false
    elseif s:sub(i, i + 3) == "null" then i = i + 4 return nil
    else local n = s:match("^-?[%d.eE+-]+", i) i = i + #n return tonumber(n) end
  end
  return valor()
end

-- ---------- GitHub de mentira ----------
local pedidos, archivosRepo = {}, { ["lector.json@main"] = nil }
local EPUB = string.rep("EPUBDATA", 100)
local servido = { epub = EPUB, sha = "s1", programada = false }
local hoy = os.date("%Y-%m-%d")
local function b64dec(d)
  local b = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
  d = d:gsub("[^" .. b .. "=]", "")
  return (d:gsub(".", function(x) if x == "=" then return "" end local r, f = "", (b:find(x) - 1) for k = 6, 1, -1 do r = r .. (f % 2 ^ k - f % 2 ^ (k - 1) > 0 and "1" or "0") end return r end)
    :gsub("%d%d%d?%d?%d?%d?%d?%d?", function(x) if #x ~= 8 then return "" end local c = 0 for k = 1, 8 do c = c + (x:sub(k, k) == "1" and 2 ^ (8 - k) or 0) end return string.char(c) end))
end
local http = {
  request = function(r)
    pedidos[#pedidos + 1] = r.method .. " " .. r.url
    assert(r.headers.Authorization == "Bearer tok", "falta el token")
    local ruta = r.url:match("/repos/u/periodico%-datos(.*)$")
    local function responder(cuerpo) r.sink(cuerpo) r.sink(nil) return 1, 200 end
    if ruta == "/contents/hoy.json?ref=ediciones" then
      return responder(encode({ fecha = hoy, numero = 8, nombre = "Periodico-" .. hoy .. ".epub", bytes = #servido.epub, sha = servido.sha, programada = servido.programada }))
    elseif ruta == "/contents/hoy.epub?ref=ediciones" then
      assert(r.headers.Accept:find("raw"), "el EPUB se pide crudo")
      return responder(servido.epub)
    elseif ruta == "/contents/lector.json?ref=main" then
      if archivosRepo.lector then return responder(encode({ sha = "abc" })) end
      return 1, 404
    elseif ruta == "/contents/lector.json" and r.method == "PUT" then
      if archivosRepo.fallaPut then return 1, 500 end
      local partes = {}
      while true do local x = r.source() if not x then break end partes[#partes + 1] = x end
      local cuerpo = decode(table.concat(partes))
      archivosRepo.lector = decode(b64dec(cuerpo.content))
      archivosRepo.sha = cuerpo.sha
      archivosRepo.rama = cuerpo.branch
      return 1, 201
    end
    return 1, 404
  end,
}

-- ---------- módulos de KOReader de mentira ----------
local ajustes = {}
_G.G_reader_settings = {
  readSetting = function(_, k) return ajustes[k] end,
  saveSetting = function(_, k, v) ajustes[k] = v end,
  flush = function() end,
}
local notificado, abierto, programado = {}, nil, {}
local function clase(t) t = t or {} t.extend = function(self, o) o = o or {} return setmetatable(o, { __index = self }) end t.new = function(self, o) return setmetatable(o or {}, { __index = self }) end return t end
local anotaciones = {
  ["Periodico-2026-01-01.epub"] = { { drawer = "lighten", text = "subrayado viejo", color = "yellow", chapter = "Papers", datetime = "2026-01-01 08:00:00" } },
  ["Periodico-2026-01-02.epub"] = { { drawer = "lighten", text = "otro", note = "mi nota" }, { text = "marcador sin drawer" } },
}
local purgados = {}
local function lsdir(p)
  local f = io.popen("ls -1 '" .. p .. "' 2>/dev/null") local t = {} for l in f:lines() do t[#t + 1] = l end f:close()
  local i = 0 return function() i = i + 1 return t[i] end
end
local modulos = {
  datastorage = { getDataDir = function() return DIR end, getSettingsDir = function() return DIR end },
  device = { home_dir = DIR },
  docsettings = { open = function(_, ruta) local n = ruta:match("[^/]+$") return { readSetting = function(_, k) return k == "annotations" and anotaciones[n] or nil end, purge = function() purgados[#purgados + 1] = n end } end },
  ["ui/widget/infomessage"] = clase({}),
  ["ui/widget/multiinputdialog"] = clase({}),
  ["ui/widget/spinwidget"] = clase({}),
  ["ui/network/manager"] = { isOnline = function() return true end, runWhenOnline = function(_, cb) cb() end },
  ["ui/widget/notification"] = { notify = function(_, t) notificado[#notificado + 1] = t end },
  ["ui/uimanager"] = { show = function(_, w) notificado[#notificado + 1] = w.text end, close = function() end, scheduleIn = function(_, s, f) programado[#programado + 1] = f end },
  ["ui/widget/container/widgetcontainer"] = clase({}),
  logger = { warn = function(...) print("aviso:", ...) end, dbg = function() end },
  ["libs/libkoreader-lfs"] = {
    attributes = function(p, k)
      if k == "mode" then
        if os.execute("test -d '" .. p .. "'") == 0 or os.execute("test -d '" .. p .. "'") == true then return "directory" end
        local f = io.open(p, "rb") if f then f:close() return "file" end return nil
      elseif k == "size" then local f = io.open(p, "rb") if not f then return nil end local n = f:seek("end") f:close() return n end
    end,
    dir = lsdir,
    mkdir = function(p) os.execute("mkdir -p '" .. p .. "'") end,
  },
  socketutil = { set_timeout = function() end, reset_timeout = function() end, FILE_BLOCK_TIMEOUT = 1, FILE_TOTAL_TIMEOUT = 1 },
  ["ffi/util"] = { template = function(s, ...) local a = { ... } return (s:gsub("%%(%d)", function(n) return tostring(a[tonumber(n)]) end)) end },
  gettext = function(s) return s end,
  json = { encode = encode, decode = decode },
  ["socket.http"] = http,
  socket = { skip = function(n, ...) return select(n + 1, ...) end },
  ltn12 = {
    sink = {
      file = function(f) return function(chunk) if chunk then f:write(chunk) else f:close() end return 1 end end,
      table = function(t) return function(chunk) if chunk then t[#t + 1] = chunk end return 1 end end,
    },
    source = { string = function(s) local dado = false return function() if dado then return nil end dado = true return s end end },
  },
  mime = { b64 = function(d)
    local b = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
    return ((d:gsub(".", function(x) local r, c = "", x:byte() for i = 8, 1, -1 do r = r .. (c % 2 ^ i - c % 2 ^ (i - 1) > 0 and "1" or "0") end return r end) .. "0000")
      :gsub("%d%d%d?%d?%d?%d?", function(x) if #x < 6 then return "" end local c = 0 for i = 1, 6 do c = c + (x:sub(i, i) == "1" and 2 ^ (6 - i) or 0) end return b:sub(c + 1, c + 1) end) .. ({ "", "==", "=" })[#d % 3 + 1])
  end },
  ["lua-ljsqlite3/init"] = { open = function() return { exec = function() return { word = { "saudade" }, libro = { "Um livro" }, create_time = { 100 }, due_time = { 200 }, review_count = { 0 }, prev_context = { "sentia uma " }, next_context = { " enorme" } } end, close = function() end } end },
  ["apps/reader/readerui"] = { showReader = function(_, r) abierto = r end },
  ["apps/filemanager/filemanager"] = {},
}
for nombre, m in pairs(modulos) do package.preload[nombre] = function() return m end end
io.open(DIR .. "/vocabulary_builder.sqlite3", "w"):close()
for nombre in pairs(anotaciones) do io.open(carpeta .. "/" .. nombre, "w"):close() end
for _, n in ipairs({ "Periodico-2025-12-30.epub", "Periodico-2025-12-31.epub", "otro-libro.epub" }) do io.open(carpeta .. "/" .. n, "w"):close() end

package.path = "plugin/periodico.koplugin/?.lua;" .. package.path
local P = dofile("plugin/periodico.koplugin/main.lua")
local fallos = 0
local function ok(cond, msg) if cond then print("ok   " .. msg) else fallos = fallos + 1 print("FALLA " .. msg) end end

-- La configuración que arma la página se toma una vez y se borra.
os.execute("mkdir -p '" .. DIR .. "/plugin'")
local cf = io.open(DIR .. "/plugin/configuracion.json", "w")
cf:write(encode({ dueno = "u", repo = "periodico-datos", token = "tok" })) cf:close()
local p = P:new{ ui = { menu = { registerToMainMenu = function() end } }, path = DIR .. "/plugin" }
p:init()
ok(ajustes.periodico and ajustes.periodico.token == "tok" and ajustes.periodico.dueno == "u", "toma el usuario y el token de configuracion.json")
ok(io.open(DIR .. "/plugin/configuracion.json") == nil, "borra configuracion.json después de leerlo")
ajustes.periodico = nil

-- Sin configurar no pide nada.
p:bajar(false)
ok(#pedidos == 0, "sin configurar no toca la red")

-- Si GitHub no recibe los subrayados, no se borra ninguna edición vieja (ahí siguen guardados).
ajustes.periodico = { dueno = "u", token = "tok", carpeta = carpeta, guardar = 1 }
archivosRepo.fallaPut = true
p:bajar(false)
ok(io.open(carpeta .. "/Periodico-2025-12-30.epub") ~= nil and io.open(carpeta .. "/Periodico-2025-12-31.epub") ~= nil, "si no pudo mandar los subrayados, no borra ediciones viejas")
ok(#purgados == 0, "ni sus subrayados guardados")
archivosRepo.fallaPut = nil
archivosRepo.lector = nil
os.remove(carpeta .. "/Periodico-" .. hoy .. ".epub")

ajustes.periodico = { dueno = "u", token = "tok", carpeta = carpeta, guardar = 3 }
p:bajar(false)
ok(archivosRepo.lector ~= nil, "manda lector.json antes de bajar")
ok(archivosRepo.rama == "main", "lector.json va a la rama main")
ok(#archivosRepo.lector.subrayados == 2, "manda los 2 subrayados (sin el marcador): " .. #archivosRepo.lector.subrayados)
ok(archivosRepo.lector.vocabulario[1].palabra == "saudade", "manda el vocabulario")
local ruta = carpeta .. "/Periodico-" .. hoy .. ".epub"
local f = io.open(ruta, "rb")
ok(f and f:read("*a") == EPUB, "bajó el EPUB completo") if f then f:close() end
ok(io.open(ruta .. ".parcial") == nil, "no quedó el archivo parcial")
ok(ajustes.periodico.ultima == hoy, "recuerda la fecha bajada")
ok(io.open(carpeta .. "/Periodico-2025-12-30.epub") == nil and io.open(carpeta .. "/Periodico-2025-12-31.epub") == nil, "borró las ediciones de más")
ok(io.open(carpeta .. "/otro-libro.epub") ~= nil, "no toca otros archivos")
ok(#purgados == 2, "borró también sus metadatos")
ok(notificado[#notificado]:find("N.º 8"), "avisa que llegó")
ok(abierto == nil, "no lo abre si no se pidió")

-- Segunda vez: ya está, no vuelve a bajar el EPUB; manda solo si cambió algo.
local antes = #pedidos
p:bajar(true)
local bajoOtraVez = false
for i = antes + 1, #pedidos do if pedidos[i]:find("hoy.epub") then bajoOtraVez = true end end
ok(not bajoOtraVez, "no baja dos veces la misma edición")
ok(notificado[#notificado]:find("Ya tienes"), "dice que ya está")

-- Envío manual con sha del archivo existente.
p:mandar(false)
ok(archivosRepo.sha == "abc", "usa el sha del lector.json que ya existe")

-- La de hoy se hizo a mano: más tarde llega la del horario, del mismo tamaño, y la reemplaza.
ok(ajustes.periodico.programada == false and ajustes.periodico.sha == "s1", "recuerda que la bajada era la hecha a mano")
if tonumber(os.date("%H")) >= 5 then
  local n = #programado
  p:quizasBajar()
  ok(#programado == n, "no vuelve a mirar enseguida")
  ajustes.periodico.revisado = os.time() - 3600
  p:quizasBajar()
  ok(#programado == n + 1, "con la de hoy hecha a mano, vuelve a mirar si llegó la del horario")
end
local nombreHoy = "Periodico-" .. hoy .. ".epub"
anotaciones[nombreHoy] = { { drawer = "lighten", text = "subrayado de la hecha a mano", color = "purple" } }
local NUEVO = string.rep("EPUBNUEV", 100)
servido.epub, servido.sha, servido.programada = NUEVO, "s2", true
-- Mientras está abierto, no lo reemplaza.
p.ui.document = { file = ruta }
p:bajar(true)
f = io.open(ruta, "rb")
ok(f and f:read("*a") == EPUB, "no reemplaza el periódico abierto") if f then f:close() end
ok(notificado[#notificado]:find("Ciérralo"), "dice que lo cierre para tener la nueva")
p.ui.document = nil
-- Si no se pueden mandar sus subrayados nuevos, tampoco.
table.insert(anotaciones[nombreHoy], { drawer = "lighten", text = "otro subrayado de la hecha a mano" })
archivosRepo.fallaPut = true
p:bajar(false)
f = io.open(ruta, "rb")
ok(f and f:read("*a") == EPUB, "no lo reemplaza si no pudo mandar los subrayados") if f then f:close() end
archivosRepo.fallaPut = nil
local purgadosAntes = #purgados
p:bajar(false)
f = io.open(ruta, "rb")
ok(f and f:read("*a") == NUEVO, "baja la versión del horario aunque mida lo mismo") if f then f:close() end
ok(purgados[#purgados] == nombreHoy and #purgados == purgadosAntes + 1, "borra las marcas viejas de esa edición")
ok(ajustes.periodico.programada == true and ajustes.periodico.sha == "s2", "ya tiene la del horario")
ok(notificado[#notificado]:find("se actualizó"), "avisa que se actualizó")
anotaciones[nombreHoy] = nil
local n2 = #programado
p:quizasBajar()
ok(#programado == n2, "con la del horario ya no vuelve a mirar")
p:mandar(false)
local sigue = false
local cuantos = 0
for _, s in ipairs(archivosRepo.lector.subrayados) do if s.texto:find("de la hecha a mano") and s.edicion == hoy then cuantos = cuantos + 1 end end
sigue = cuantos == 2
ok(sigue, "lo subrayado en la versión anterior se sigue mandando")

-- Menú.
local menu = {}
p:addToMainMenu(menu)
local items = menu.periodico.sub_item_table_func()
ok(#items == 8, "el menú tiene 8 entradas")
ok(items[1].text_func() == "Abrir el de hoy", "el menú ofrece abrir el de hoy")
items[1].callback()
ok(abierto == ruta, "abre el de hoy desde el menú")

os.execute("rm -rf '" .. DIR .. "'")
print(fallos == 0 and "\nTodo bien." or ("\n" .. fallos .. " fallas."))
os.exit(fallos == 0 and 0 or 1)
