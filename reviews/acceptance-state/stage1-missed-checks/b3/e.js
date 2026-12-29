const ids=[];
for (let i=0;i<3;i++){ const f=await S.ctl('files',{who:'r7',photos:1,videos:0}); const m=f.match(/\[.*\]/)[0]; const r=await S.ctl('submitText',{who:'r7',category:'Road surfacing',district:'West',text:'CH4 звернення '+(i+1),mediaIds:m,objectId:''}); const id=r.match(/"id":"([^"]+)"/)?.[1]; ids.push(id||r); if(id) await S.ctl('showAndFollow',{complaintId:id,follower:'r2'}); }
S.c4=ids; return ids;
