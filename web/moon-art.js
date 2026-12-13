(function(root) {
  "use strict";
  const tau=Math.PI*2;
  const clamp=(x,a,b)=>Math.max(a,Math.min(x,b));
  const colors=[
    ["#672445","#f77e52","#ffda83","#9d4754","#6d3044","#923b46","#402448","#ffb979"],
    ["#203966","#51959a","#ffdf9b","#497986","#285266","#276f70","#122c50","#97f8d2"],
    ["#30235b","#985789","#ffbd80","#744071","#422859","#573775","#1b1c46","#ffa7c5"],
    ["#13183f","#59468f","#f79968","#463572","#28204a","#313677","#0e1536","#75eaff"]
  ];
  const mix=(n)=>{const x=Math.sin(n*718.728)*47117;return x-Math.floor(x);};
  function painter(g) {
    function fill(c){g.fillStyle=c;g.fill();}
    function oval(x,y,rx,ry,color) {
      g.beginPath();g.ellipse(x,y,rx,ry,0,0,tau);fill(color);
    }
    function path(points,color,line) {
      g.beginPath();g.moveTo(points[0],points[1]);
      for(let i=2;i<points.length;i+=2)g.lineTo(points[i],points[i+1]);
      if(line){g.lineWidth=line;g.strokeStyle=color;g.stroke();}else fill(color);
    }
    function glow(x,y,r,color) {
      const a=g.createRadialGradient(x,y,0,x,y,r);
      a.addColorStop(0,color+"d9");a.addColorStop(.55,color+"50");a.addColorStop(1,color+"00");
      oval(x,y,r,r,a);
    }
    function star(x,y,r,color) {
      path([x,y-r,x+r*.24,y-r*.2,x+r*.86,y,x+r*.24,y+r*.2,x,y+r,x-r*.24,y+r*.2,x-r*.86,y,x-r*.24,y-r*.2],color);
    }
    return {oval,path,glow,star};
  }
  // Cache the landscape independently of the moving water and player.
  function landscape(g,stage) {
    const {oval,path,glow,star}=painter(g), p=colors[stage];
    const sky=g.createLinearGradient(0,0,0,480);
    [0,.18,.265,.28,.49,1].forEach((y,i)=>sky.addColorStop(y,p[[0,1,2,1,5,6][i]]));
    g.fillStyle=sky;g.fillRect(0,0,400,480);
    const mx=[277,110,239,197][stage], my=71;
    glow(mx,my,91,"#ffcb6f");oval(mx,my,31,31,"#ffecad");
    for(let i=0;i<55;i++) {
      const x=mix(i+9)*400,y=mix(i+21)*103;
      if(i%8===0) star(x,y,3.1,"#ffedaf");
      else oval(x,y,.8,.8,"#ffe4a3");
    }
    for(let i=0;i<7;i++) {
      const x=mix(i+11)*415,y=37+mix(i)*52;
      oval(x,y,34,2,"#ffedb950");oval(x+16,y-3,21,2,"#ffedb946");
    }
    for(let j=0;j<2;j++){
      const ridge=[0,130];
      for(let x=0;x<=400;x+=4) {
        const a=Math.abs(200-x)/200;
        ridge.push(x,118+j*9-(12+45*a)*(.61+.26*Math.sin(x*.081+j*7)+.12*Math.sin(x*.17+j))*(j ? .78 : 1)-mix(x)*3);
      }
      path([...ridge,400,131],p[3+j]);
    }
    function tower(x,y,k) {
      g.save();g.translate(x,y);g.scale(k,k);
      path([0,-64,0,-46],"#531e38",1.7);
      for(let i=0;i<3;i++) {
        const w=11+4*i,a=-46+16*i;
        g.fillStyle="#702838";g.fillRect(-w,a,w*2,17);
        for(let j=3;j<2*w-2;j+=6) {g.fillStyle="#ffc265";g.fillRect(j-w,a+4,3,8);}
        const roof=[-w-10,a-5,-w,a-4,0,a-11,w,a-4,w+10,a-5,w,a+2,-w,a+2];
        path(roof,"#311f3e");path(roof.slice(0,10),"#ffb553",1.3);
      }
      g.restore();
    }
    tower(35,128,1.3);tower(359,128,1);tower(317,128,.48);
    for(let i=0;i<78;i++){
      const x=mix(150+i)*400,y=134+mix(i+68)*328;
      oval(x,y,3+mix(i)*12,.6,p[7]+"47");
    }
    for(let i=0;i<38;i++){
      const y=132+mix(70+i)*240;
      oval(200+(mx-200)*Math.max(0,1-(y-130)/180)+(mix(i)*2-1)*(12+y/10),y,2+mix(i-1)*11,.9,"#ffce6e52");
    }
    for(const side of [-1,1]){
      path([200+side*29,129,200+side*220,132,200+side*220,349,200+side*128,210],p[4]);
      path([200+side*29,129,200+side*126,210,200+side*220,349],"#f3a362",1.8);
      for(let i=0;i<26;i++){
        const x=200+side*(62+i*6),y=131+i*3.1;
        oval(x,y,8+i*.62,5+i*.65,p[6]);
        oval(x,y-5-i*.38,6+i*.48,2+i*.28,i%2?p[3]:p[4]);
        if(i%4===0) {
          path([x,y,x,y-20-i],p[6],2);
          glow(x,y-20-i,14,"#ff8738");oval(x,y-20-i,3+i*.07,4+i*.09,"#ffcf67");
        }
      }
    }
  }
  function draw(g,s,sky,bears,buddy,effects=[],reduced=false) {
    const {oval,path,glow,star}=painter(g), p=colors[s.stage], t=s.time;
    const scale=z=>z/(2.25-1.25*z);
    const pos=(lane,f)=>200+lane*(10+62*f);
    g.save();
    if(!reduced && s.safeFor>.9)g.translate(Math.sin(t*87)*2,Math.sin(t*51)*2);
    g.drawImage(sky,0,0,400,480);
    for(let i=0;i<39;i++){
      const f=scale(((i*.617+s.elapsed*.39)%1.09)), x=pos(mix(i+50)*5-2.5,f), y=130+251*f;
      path([x,y,x+(x-200)*.08*f,y+(s.boost?40:9)*f],p[7]+"73",.6+f);
    }
    if (!reduced) for(let i=0;i<15;i++) {
      const x=(mix(i)*400+Math.sin(t+i)*8),y=125-((mix(16+i)*116+t*9)%118);
      if (i%3) oval(x,y,1.35,1.35,"#ffda76");
      else {glow(x,y,12,"#ffa639");oval(x,y,2.7,4,"#ffb747");}
    }
    for(let i=-2;i<=2;i++) {
      const x=pos(i,1);
      path([pos(i-.49,0),131,pos(i-.49,1.28),451],"#fff0cb2a",1);
      oval(x,384,22,4,"#ffffff19");
    }
    path([pos(2.49,0),131,pos(2.49,1.28),451],"#fff0cb2a",1);
    for(let i=s.rows.length-1;i>=0;i--) {
      const obj=s.rows[i],z=1-(obj.at-s.elapsed)/2.6;
      if(z<0||obj.done)continue;
      const f=scale(z), x=pos(obj.x,f),y=130+251*f, k=.24+.79*f;
      g.save();g.translate(x,y);g.scale(k,k);
      oval(0,0,23,6,"#180e344c");
      if(obj.kind==="rock"){
        oval(0,0,26,7,"#ffd5b070");
        path([-22,-2,-13,-29,-3,-34,16,-23,22,-3,3,4],"#301f3c");
        path([-22,-2,-13,-29,-3,-34,2,-15,-8,-5],"#65526d");
        path([-14,-26,-3,-34,16,-23,1,-20],"#b38285");
        path([-8,-18,0,-24,8,-18],"#ff8462",3);
        path([-8,-11,0,-17,8,-11],"#ff8462",3);
      } else if(obj.kind==="eddy") {
        oval(0,-4,27,14,"#200e39");
        g.scale(1,.61);g.translate(0,-6);g.rotate(4*t);
        for(let j=0;j<3;j++) {
          g.rotate(tau/3);g.beginPath();g.moveTo(2,0);g.quadraticCurveTo(10,21,26,-6);
          g.quadraticCurveTo(12,29,2,0);g.lineWidth=2.6;g.strokeStyle="#ff80b9";g.stroke();
        }
      } else {
        const gold=obj.kind==="gold";
        g.translate(0,-19+(reduced?0:Math.sin(i+t*6)*2));glow(0,0,31,gold?"#ffab37":"#ff642d");
        if(gold) {
          g.save();g.rotate(Math.PI/4);g.fillStyle="#ffb136";g.fillRect(-12,-12,24,24);
          g.strokeStyle="#fff4a3";g.lineWidth=2;g.strokeRect(-12,-12,24,24);g.restore();
          star(0,0,11,"#fffbdc");
        } else {
          path([0,11,0,18],"#ffcc51",3);oval(0,0,13,12,"#ff5c32");oval(0,0,8,12,"#ffa429");
          path([-6,-12,6,-12],"#ffda68",3);path([-6,12,6,12],"#ffda68",3);star(0,0,7,"#fffed9");
        }
      }
      g.restore();
    }
    const bx=pos(s.x,1),by=382;
    for(let i=0;i<8;i++) {
      const a=(i/8+t*1.3)%1;
      g.globalAlpha=1-a;
      for(const sign of [-1,1])path([bx+18*sign,by+5,bx+sign*(20+a*41),by+9+a*94],s.boost?"#fff790":"#ffe6b870",2+4*a);
    }
    g.globalAlpha=1;
    g.save();g.translate(bx,by+(reduced?0:Math.sin(5*t)*1.8));
    if (s.boost) {glow(0,-20,71,"#ffbc2c");star(0,-10,46,"#fff3a999");}
    if (s.safeFor) {oval(0,-18,42,42,"#fc8a7b66");g.globalAlpha=.78;}
    g.rotate(clamp((s.target-s.x)*.17,-.28,.28));
    path([-33,-21,0,-30,33,-21,23,3,0,10,-23,3],"#512033");
    path([-28,-20,0,-26,28,-20,0,-9],"#ee9456");
    if (bears.complete && bears.naturalWidth) {
      const unit=bears.naturalWidth/8;
      g.drawImage(bears,unit*buddy,0,unit,bears.naturalHeight,-25,-58,50,50);
    } else {oval(0,-31,19,17,"#ffce87");oval(-7,-31,2,3,"#553022");oval(7,-31,2,3,"#553022");}
    path([-34,-21,0,-11,34,-21,24,0,0,11,-24,0],"#bf3432");
    path([-34,-21,0,-11,34,-21],"#ffd971",4);
    path([-26,-4,0,8,26,-4],"#ffa549",3);
    star(0,-6,10,"#fff2ad");
    g.restore();
    if(!reduced) for (const fx of effects) {
      const a=(t-fx.t)/.65;
      if(a>1)continue;
      g.globalAlpha=1-a;
      for(let j=0;j<8;j++){
        const v=j*tau/8;
        star(pos(fx.x,1)+Math.sin(v)*a*54,348+Math.cos(v)*a*49,4,fx.n?"#ffed97":"#ff817b");
      }
      g.font="bold 20px sans-serif";g.textAlign="center";g.fillStyle="#fff5bc";
      g.fillText(fx.n?"+"+fx.n:"−1",pos(fx.x,1),310-a*58);
    }
    g.restore();
  }
  root.MoonArt={landscape,draw};
})(window);
