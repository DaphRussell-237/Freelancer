const fs=require('fs');
let s=fs.readFileSync('assets/js/dispatcher.js','utf8');
for(const needle of ["' + SB.LT(' moving'","' + SB.LT(' open alerts'","' + SB.LT(' School'","New trip","Scheduled ","Direction"]){
  let i=0; while((i=s.indexOf(needle,i))>=0){ console.log(needle, '::', JSON.stringify(s.slice(Math.max(0,i-60), i+100))); i+=needle.length; }
}