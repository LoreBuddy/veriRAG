curl -X POST http://localhost:3000/nodes -H "Content-Type: application/json" -d '{"name":"Root"}'

curl.exe -X POST http://localhost:3000/nodes -H "Content-Type: application/json" -d '{\"name\":\"Child\",\"parentId\":\"6b0ee1227c288f429e7a97ed\"}'