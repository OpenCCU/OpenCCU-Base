#!/bin/tclsh

#Typ dieser Beschreibung (Schlüssel)
#-----------------------------------------------------------------------
set TYPE "HB-DIS-EP-75BW-MAINS"

#Beschreibung des Gerätetyps
#-----------------------------------------------------------------------
set DESCRIPTION "HB-DIS-EP-75BW-MAINS"

#Projektseite des Selbstbaugeräts (leer, wenn keine bekannt ist)
#-----------------------------------------------------------------------
set PROJECT_URL "https://github.com/jp112sdl/HB-Dis-EP-75BW"

#Pfade zu den Bildern verschiedener Größe
#lappend PATHLIST <Pixellänge maximale Ausdehnung> <Pfad zum Bild>
#-----------------------------------------------------------------------
set     PATHLIST ""
lappend PATHLIST [list  50	"/config/img/devices/50/hb-dis-ep-75bw-mains_thumb.png"]
lappend PATHLIST [list  250	"/config/img/devices/250/hb-dis-ep-75bw-mains.png"]

set P ""
