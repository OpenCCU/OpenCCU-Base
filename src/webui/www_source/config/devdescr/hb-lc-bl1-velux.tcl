#!/bin/tclsh

#Typ dieser Beschreibung (Schlüssel)
#-----------------------------------------------------------------------
set TYPE "HB-LC-Bl1-Velux"

#Beschreibung des Gerätetyps
#-----------------------------------------------------------------------
set DESCRIPTION "HB-LC-Bl1-Velux"

#Projektseite des Selbstbaugeräts (leer, wenn keine bekannt ist)
#-----------------------------------------------------------------------
set PROJECT_URL "https://github.com/pa-pa/AskSinPP/tree/master/examples/custom/HB-LC-Bl1-Velux"

#Pfade zu den Bildern verschiedener Größe
#lappend PATHLIST <Pixellänge maximale Ausdehnung> <Pfad zum Bild>
#-----------------------------------------------------------------------
set     PATHLIST ""
lappend PATHLIST [list  50	"/config/img/devices/50/7_hm-lc-bl1-fm_thumb.png"]
lappend PATHLIST [list  250	"/config/img/devices/250/7_hm-lc-bl1-fm.png"]

set P ""
