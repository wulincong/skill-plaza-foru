// Use librsvg's Cairo renderer so text shaping matches the layout preflight.
imports.gi.versions.Rsvg = '2.0'
const { Rsvg } = imports.gi
const Cairo = imports.cairo
const [source, output, width, height] = ARGV
const viewport = new Rsvg.Rectangle({ x: 0, y: 0, width: Number(width), height: Number(height) })
const drawing = Rsvg.Handle.new_from_file(source)
drawing.set_dpi(72)
const surface = new Cairo.PDFSurface(output, viewport.width, viewport.height)
const context = new Cairo.Context(surface)
drawing.render_document(context, viewport)
if (typeof surface.finish === 'function') {
  surface.finish()
} else {
  // Older GJS finalizes the surface on process exit after flushing its one page.
  context.showPage()
  context.$dispose()
}
