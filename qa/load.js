// k6 read-only reachability profile for a local QA server.
import http from 'k6/http'
import { check, sleep } from 'k6'
export const options={ stages:[{duration:'10s',target:5},{duration:'20s',target:10},{duration:'10s',target:0}],thresholds:{http_req_failed:['rate<0.01']}}
export default function(){const res=http.get('http://localhost:8000/api/v1/health');check(res,{'reachable':r=>r.status===200});sleep(1)}
