const out={};
out.h1=await S.hideEv(1,'HIDEWHY-R2B');
out.r2=(await S.ctl('reopen',{who:'r1',complaintId:S.c2.id,reason:'REASON2-MARK'})).slice(25,80);
out.c3=await S.closeUI(['r3a.jpg'],'CLOSE3-COMMENT');
out.h2=await S.hideEv(0,'HIDEWHY-R3A');
return out;
