const vertex='attribute vec2 a; varying vec2 uv; void main(){ uv=a*.5+.5; gl_Position=vec4(a,0.,1.); }';

export function createWaterRenderer(canvas,fragment,image,fieldSize=0,withWake=false){
 const gl=canvas.getContext('webgl',{alpha:false,antialias:false,powerPreference:'low-power'});
 if(!gl)throw Error('WebGL unavailable');
 function shader(type,source){
  const sh=gl.createShader(type);
  gl.shaderSource(sh,source);gl.compileShader(sh);
  if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
  return sh;
 }
 const program=gl.createProgram(),vs=shader(gl.VERTEX_SHADER,vertex),fs=shader(gl.FRAGMENT_SHADER,fragment);
 gl.attachShader(program,vs);gl.attachShader(program,fs);gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.deleteShader(vs);gl.deleteShader(fs);gl.useProgram(program);
 const buffer=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,buffer);
 gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
 const loc=gl.getAttribLocation(program,'a');gl.enableVertexAttribArray(loc);gl.vertexAttribPointer(loc,2,gl.FLOAT,false,0,0);
 function texture(unit,linear=true){
  gl.activeTexture(gl.TEXTURE0+unit);
  const tex=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,tex);
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,linear?gl.LINEAR:gl.LINEAR_MIPMAP_LINEAR);
  if(linear){
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
   gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
  }
  return tex;
 }
 texture(0);
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,image);
 let pair=[],wake;
 if(fieldSize){
  gl.uniform1i(gl.getUniformLocation(program,'lightMap'),0);
  pair=[2,3].map(unit=>{
   const tex=texture(unit,false);
   gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,fieldSize,fieldSize,0,gl.RGBA,gl.UNSIGNED_BYTE,null);
   return tex;
  });
  gl.activeTexture(gl.TEXTURE0);
 }
 if(withWake){
  wake=texture(4);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,1,1,0,gl.RGBA,gl.UNSIGNED_BYTE,new Uint8Array([128,128,128,255]));
  gl.uniform1i(gl.getUniformLocation(program,'wakeField'),4);
 }
 const u=Object.fromEntries(['size','par','t','d','blend','currentField','nextField','rayTransmission','wakeGain'].map(n=>[n,gl.getUniformLocation(program,n)]));
 return {
  resize(w,h){if(canvas.width!==w)canvas.width=w;if(canvas.height!==h)canvas.height=h;gl.viewport(0,0,w,h)},
  setField(slot,pixels){
   gl.activeTexture(gl.TEXTURE2+slot);gl.bindTexture(gl.TEXTURE_2D,pair[slot]);
   gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,fieldSize,fieldSize,gl.RGBA,gl.UNSIGNED_BYTE,pixels);gl.generateMipmap(gl.TEXTURE_2D);
  },
  draw({width,height,time,depth,cameraX,cameraY,step,blend,transmission,wakeField}){
   if(fieldSize){
    gl.uniform1i(u.currentField,2+step%2);gl.uniform1i(u.nextField,3-step%2);
    gl.uniform1f(u.blend,blend);gl.uniform3fv(u.rayTransmission,transmission);
    if(withWake){
     gl.uniform1f(u.wakeGain,wakeField?1:0);
     if(wakeField){gl.activeTexture(gl.TEXTURE4);gl.bindTexture(gl.TEXTURE_2D,wake);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,wakeField.W,wakeField.H,0,gl.RGBA,gl.UNSIGNED_BYTE,wakeField.tex)}
    }
   }
   gl.uniform2f(u.size,width,height);gl.uniform2f(u.par,cameraX,cameraY);
   gl.uniform1f(u.t,time);gl.uniform1f(u.d,depth);gl.drawArrays(gl.TRIANGLE_STRIP,0,4);
  }
 };
}
