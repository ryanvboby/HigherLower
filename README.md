# Higher Lower Health Game

A static classic-mode Higher Lower game built from the aggregate hospital episodes JSON.

## Run

```sh
npm run build:data
npm start
```

Then open `http://127.0.0.1:4173`.

The data build script reads:

```txt
/Users/rv/Desktop/team3_project/client/dist/data/1998-2025-aggregate.json
```

You can pass a different source file if needed:

```sh
npm run build:data -- /path/to/1998-2025-aggregate.json
```
