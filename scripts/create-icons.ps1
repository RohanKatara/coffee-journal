Add-Type -AssemblyName System.Drawing
foreach ($size in @(192, 512)) {
  $bitmap = [Drawing.Bitmap]::new($size, $size)
  $canvas = [Drawing.Graphics]::FromImage($bitmap)
  $canvas.SmoothingMode = [Drawing.Drawing2D.SmoothingMode]::AntiAlias
  $canvas.ScaleTransform($size / 100.0, $size / 100.0)
  $canvas.Clear([Drawing.ColorTranslator]::FromHtml('#fcf8ec'))
  $peach = [Drawing.ColorTranslator]::FromHtml('#345745')
  $brush = [Drawing.SolidBrush]::new($peach)
  $pen = [Drawing.Pen]::new($peach, 5)
  $canvas.DrawEllipse($pen, 52, 38, 19, 15)
  $canvas.FillEllipse($brush, 29, 33, 32, 29)
  $canvas.FillRectangle($brush, 29, 33, 32, 14)
  $canvas.DrawLine($pen, 28, 68, 69, 68)
  $bitmap.Save((Join-Path (Get-Location) "public/icon-$size.png"), [Drawing.Imaging.ImageFormat]::Png)
  $canvas.Dispose()
  $brush.Dispose()
  $pen.Dispose()
  $bitmap.Dispose()
}
