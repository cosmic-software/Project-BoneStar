"""Dormant, UNTESTED prototype. Not a production exporter.
Exports one GLB per mesh with scene placement baked into the GLB by Blender.
Identity VEML transforms avoid duplicating placement. Runtime basis and units
must be verified before use. See docs/2026-12-01_COLD_STORAGE_HANDOFF.md.
"""
bl_info = {"name": "WebVerse VEML Prototype", "version": (0, 1, 0),
           "blender": (3, 0, 0), "category": "Import-Export"}
import bpy
from bpy_extras.io_utils import ExportHelper
from pathlib import Path
import xml.etree.ElementTree as ET
import uuid

NS = "http://www.fivesqd.com/schemas/veml/3.0"
XSI = "http://www.w3.org/2001/XMLSchema-instance"
ET.register_namespace("", NS)
ET.register_namespace("xsi", XSI)

def element(parent, name, value=None, **attrs):
    node = ET.SubElement(parent, f"{{{NS}}}{name}", attrs)
    node.text = value
    return node

class ExportVEML(bpy.types.Operator, ExportHelper):
    bl_idname = "export_scene.veml_prototype"
    bl_label = "Export WebVerse VEML (experimental)"
    filename_ext = ".veml"
    selected_only: bpy.props.BoolProperty(name="Selected only", default=True)

    def execute(self, context):
        path = Path(self.filepath)
        assets = path.parent / (path.stem + "_assets")
        assets.mkdir(parents=True, exist_ok=True)
        root = ET.Element(f"{{{NS}}}veml")
        element(element(root, "metadata"), "title", path.stem)
        env = element(root, "environment")
        element(element(env, "background"), "color", "#000000")
        selected = list(context.selected_objects)
        active = context.view_layer.objects.active
        objects = selected if self.selected_only else list(context.view_layer.objects)
        try:
            for obj in objects:
                if obj.type != "MESH" or not obj.visible_get():
                    continue
                bpy.ops.object.select_all(action="DESELECT")
                obj.select_set(True)
                context.view_layer.objects.active = obj
                ident = str(uuid.uuid5(uuid.NAMESPACE_URL, obj.name))
                asset = assets / (ident + ".glb")
                result = bpy.ops.export_scene.gltf(filepath=str(asset),
                    export_format="GLB", use_selection=True, export_apply=True,
                    export_yup=True)
                if "FINISHED" not in result:
                    raise RuntimeError("GLB export failed: " + obj.name)
                ent = element(env, "entity", tag=obj.name, id=ident,
                              **{f"{{{XSI}}}type": "mesh"})
                tr = element(ent, "transform", **{f"{{{XSI}}}type": "scaletransform"})
                element(tr, "position", x="0", y="0", z="0")
                element(tr, "rotation", x="0", y="0", z="0", w="1")
                element(tr, "scale", x="1", y="1", z="1")
                rel = asset.relative_to(path.parent).as_posix()
                element(ent, "mesh-name", rel)
                element(ent, "mesh-resource", rel)
            ET.ElementTree(root).write(path, encoding="utf-8", xml_declaration=True)
        except Exception as exc:
            self.report({"ERROR"}, str(exc))
            return {"CANCELLED"}
        finally:
            bpy.ops.object.select_all(action="DESELECT")
            for obj in selected:
                obj.select_set(True)
            context.view_layer.objects.active = active
        return {"FINISHED"}

def menu(self, context):
    self.layout.operator(ExportVEML.bl_idname)

def register():
    bpy.utils.register_class(ExportVEML)
    bpy.types.TOPBAR_MT_file_export.append(menu)

def unregister():
    bpy.types.TOPBAR_MT_file_export.remove(menu)
    bpy.utils.unregister_class(ExportVEML)

if __name__ == "__main__":
    register()
