#!/bin/tclsh

#Typ dieser Beschreibung (Schlüssel)
#-----------------------------------------------------------------------
set TYPE "HB-UNI-SenAct-4-4-SC"

#Beschreibung des Gerätetyps
#-----------------------------------------------------------------------
set DESCRIPTION "HB-UNI-SenAct-4-4-SC"

#Projektseite des Selbstbaugeräts (leer, wenn keine bekannt ist)
#-----------------------------------------------------------------------
set PROJECT_URL "https://github.com/jp112sdl/HB-UNI-SenAct-4-4"

#Pfade zu den Bildern verschiedener Größe
#lappend PATHLIST <Pixellänge maximale Ausdehnung> <Pfad zum Bild>
#-----------------------------------------------------------------------
set     PATHLIST ""
lappend PATHLIST [list  50	"/config/img/devices/50/hb-uni-senact-4-4_thumb.png"]
lappend PATHLIST [list  250	"/config/img/devices/250/hb-uni-senact-4-4.png"]

set P ""
