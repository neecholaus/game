/** Reads how bright the middle of the finished picture is, a few times a second at most, without ever making the graphics card wait. */
export class Glance {
  /** 0 black to 1 white, as last seen. */
  brightness = 1;
  private side = 12;
  private bytes = new Uint8Array(this.side * this.side * 4);
  private buffer: WebGLBuffer | null = null;
  private fence: WebGLSync | null = null;
  private last = 0;

  /** Call straight after drawing to the screen. */
  look(gl: WebGL2RenderingContext, now = performance.now()): void {
    const { side, bytes } = this;
    if (this.fence) {
      // Asking whether it is done makes some browsers wait for the card, so give it time to be.
      if (now - this.last < 120) return;
      const state = gl.clientWaitSync(this.fence, 0, 0);
      if (state === gl.TIMEOUT_EXPIRED) return;
      gl.deleteSync(this.fence);
      this.fence = null;
      if (state === gl.WAIT_FAILED) return;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buffer);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, bytes);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      let sum = 0;
      for (let i = 0; i < bytes.length; i += 4) sum += bytes[i] * 0.3 + bytes[i + 1] * 0.59 + bytes[i + 2] * 0.11;
      this.brightness = sum / (side * side * 255);
      return;
    }
    if (now - this.last < 240) return;
    this.last = now;
    if (!this.buffer) {
      this.buffer = gl.createBuffer();
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes.length, gl.STREAM_READ);
    } else gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.buffer);
    gl.readPixels((gl.drawingBufferWidth - side) >> 1, (gl.drawingBufferHeight - side) >> 1, side, side, gl.RGBA, gl.UNSIGNED_BYTE, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    this.fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
  }
}
