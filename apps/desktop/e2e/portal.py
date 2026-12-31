# A stand-in for the Linux desktop's settings portal, for linux-theme.spec.mjs. "Set" changes the color scheme (1 dark, 2 light).
import dbus
import dbus.mainloop.glib
import dbus.service
from gi.repository import GLib

SETTINGS = "org.freedesktop.portal.Settings"
LOOK = "org.freedesktop.appearance"


class Portal(dbus.service.Object):
    scheme = 1

    def value(self):
        return dbus.UInt32(self.scheme, variant_level=1)

    def check(self, space, key):
        if (space, key) != (LOOK, "color-scheme"):
            raise dbus.exceptions.DBusException("Not found", name="org.freedesktop.portal.Error.NotFound")

    @dbus.service.method(SETTINGS, in_signature="ss", out_signature="v")
    def ReadOne(self, space, key):
        self.check(space, key)
        return self.value()

    @dbus.service.method(SETTINGS, in_signature="ss", out_signature="v")
    def Read(self, space, key):
        self.check(space, key)
        return dbus.UInt32(self.scheme, variant_level=2)

    @dbus.service.method(SETTINGS, in_signature="as", out_signature="a{sa{sv}}")
    def ReadAll(self, spaces):
        return {LOOK: {"color-scheme": self.value()}}

    @dbus.service.signal(SETTINGS, signature="ssv")
    def SettingChanged(self, space, key, value):
        pass

    @dbus.service.method("test.Portal", in_signature="u")
    def Set(self, scheme):
        self.scheme = int(scheme)
        self.SettingChanged(LOOK, "color-scheme", self.value())

    @dbus.service.method(dbus.PROPERTIES_IFACE, in_signature="ss", out_signature="v")
    def Get(self, interface, prop):
        return dbus.UInt32(2, variant_level=1)


dbus.mainloop.glib.DBusGMainLoop(set_as_default=True)
bus = dbus.SessionBus()
name = dbus.service.BusName("org.freedesktop.portal.Desktop", bus)
Portal(bus, "/org/freedesktop/portal/desktop")
print("ready", flush=True)
GLib.MainLoop().run()
