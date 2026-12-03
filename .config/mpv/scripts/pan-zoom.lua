-- Scroll to zoom toward the cursor, drag to pan (mpv 0.34 has no cursor-centric zoom built in).
-- Bound in input.conf:
--   WHEEL_UP / WHEEL_DOWN  script-binding pan_zoom/zoom-in / zoom-out
--   MBTN_LEFT              script-binding pan_zoom/click: a click toggles pause as before; while
--                          zoomed in, a drag of more than a few pixels pans the video instead
--                          (at fit, a drag still moves the window).
-- alt+Backspace (mpv default) resets zoom and pan; zooming back out to fit resets pan too.
--
-- Geometry: osd-dimensions gives the video's drawn rectangle (margins ml/mr/mt/mb, negative once it
-- overflows the window) in the same pixels as mouse-pos. video-zoom is log2 scale; video-pan-x/y
-- shift the video by that fraction of its scaled width/height.

-- In a window, mpv's window-dragging moves the whole window on a left drag before any binding sees
-- it. Turn it off while zoomed in (so the drag pans the video), back to its own value at fit.
local drag_default = mp.get_property_bool("window-dragging", true)
mp.observe_property("video-zoom", "number", function(_, z)
    mp.set_property_bool("window-dragging", not (z and z > 0) and drag_default)
end)

local STEP = 0.15       -- zoom per wheel notch (log2: ~11%)
local MAX_ZOOM = 5      -- 32x
local DRAG_PX = 5       -- movement before a press counts as a drag, not a click

local function rect()
    local d = mp.get_property_native("osd-dimensions")
    if not d or not d.w or d.w <= 0 then return nil end
    local w, h = d.w - d.ml - d.mr, d.h - d.mt - d.mb
    if w <= 0 or h <= 0 then return nil end
    return { x = d.ml, y = d.mt, w = w, h = h }
end

-- Zoom by `delta` keeping the video point under the cursor under the cursor.
local function zoom(delta)
    local z = mp.get_property_number("video-zoom", 0)
    local nz = math.max(0, math.min(MAX_ZOOM, z + delta))
    if nz == z then return end
    if nz == 0 then  -- back to fit: centre it again
        mp.set_property_number("video-zoom", 0)
        mp.set_property_number("video-pan-x", 0)
        mp.set_property_number("video-pan-y", 0)
        return
    end
    local r, m = rect(), mp.get_property_native("mouse-pos")
    if not (r and m) then
        mp.set_property_number("video-zoom", nz)
        return
    end
    local f = 2 ^ (nz - z)
    local function pan(axis, pos, start, size)
        local p = mp.get_property_number("video-pan-" .. axis, 0)
        local rel = (pos - start) / size            -- cursor as a fraction across the video
        local anchor = start + size / 2 - p * size  -- where the video's centre sits at pan 0
        local new = size * f
        local centre = pos + (0.5 - rel) * new      -- centre that keeps `rel` under the cursor
        return (centre - anchor) / new
    end
    local px, py = pan("x", m.x, r.x, r.w), pan("y", m.y, r.y, r.h)
    mp.set_property_number("video-zoom", nz)
    mp.set_property_number("video-pan-x", px)
    mp.set_property_number("video-pan-y", py)
end

mp.add_key_binding(nil, "zoom-in", function() zoom(STEP) end, { repeatable = true })
mp.add_key_binding(nil, "zoom-out", function() zoom(-STEP) end, { repeatable = true })

-- Left button: click = pause, drag (when zoomed in) = pan.
local press  -- {x, y, pan_x, pan_y, w, h, dragging} while the button is down

local function on_move(_, m)
    if not (press and m) then return end
    local dx, dy = m.x - press.x, m.y - press.y
    if not press.dragging then
        if math.abs(dx) < DRAG_PX and math.abs(dy) < DRAG_PX then return end
        if mp.get_property_number("video-zoom", 0) <= 0 then return end  -- nothing to pan at fit
        press.dragging = true
    end
    mp.set_property_number("video-pan-x", press.pan_x + dx / press.w)
    mp.set_property_number("video-pan-y", press.pan_y + dy / press.h)
end

mp.add_key_binding(nil, "click", function(e)
    if e.event == "down" then
        local m, r = mp.get_property_native("mouse-pos"), rect()
        if not (m and r) then press = { click_only = true } return end
        press = { x = m.x, y = m.y, w = r.w, h = r.h,
                  pan_x = mp.get_property_number("video-pan-x", 0),
                  pan_y = mp.get_property_number("video-pan-y", 0) }
        mp.observe_property("mouse-pos", "native", on_move)
    elseif e.event == "up" then
        mp.unobserve_property(on_move)
        if press and not press.dragging then mp.command("cycle pause") end
        press = nil
    elseif e.event == "press" then  -- no separate down/up (shouldn't happen for a mouse button)
        mp.command("cycle pause")
    end
end, { complex = true })
