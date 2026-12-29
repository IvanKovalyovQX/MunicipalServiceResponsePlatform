exec(open('b-lib.py').read())
def depts(): return {x['name']['en']:x for x in call('root','GET','/admin/cities/%s/departments'%C)[1]['items']}
g=depts()['Green spaces service']
print(call('root','DELETE','/admin/departments/%s?version=%d'%(g['id'],g['version'])))
s,t=call('root','POST','/admin/cities/%s/departments'%C,{'name':{'uk':'Служба тест','en':'Route probe'}}); print(s)
print(ctl('setRoute',category='Road surfacing',district='West District',department='Route probe'))
print(call('root','DELETE','/admin/departments/%s?version=1'%t['id']))
print(ctl('setRoute',category='Road surfacing',district='West District',department='Repair service'))
print(call('root','DELETE','/admin/departments/%s?version=1'%t['id']))
