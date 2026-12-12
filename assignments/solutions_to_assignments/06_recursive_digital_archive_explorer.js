//Initial structure:
const archive = {
    type: "folder",
    name: "Learning Library",
    entries: [
        {
            type: "folder",
            name: "JavaScript",
            entries: [
                { type: "file", name: "arrays.js", extension: ".js", sizeKB: 12 },
                {
                    type: "folder",
                    name: "Recursion",
                    entries: [
                        { type: "file", name: "factorial.js", extension: ".js", sizeKB: 8 },
                        { type: "file", name: "tree_traversal.js", extension: ".js", sizeKB: 16 }
                    ]
                }
            ]
        },
        {
            type: "folder",
            name: "Web",
            entries: [
                { type: "file", name: "layout.css", extension: ".css", sizeKB: 20 },
                { type: "file", name: "index.html", extension: ".html", sizeKB: 10 }
            ]
        }
    ]
};

function getArchiveSummary(folder){
    if(!folder || folder.type !== "folder") {
        return {folderCount: 0, fileCount: 0, totalSizeKB: 0};
    }
    let folderCount = 1; // Count the current folder
    let fileCount = 0;
    let totalSizeKB = 0;
    for(let i=0;i<folder.entries.length;i++){
        const entry = folder.entries[i];
        if(entry.type === "file"){
            fileCount++;
            totalSizeKB += entry.sizeKB;
        }
        else if(entry.type === "folder"){
            const subFolderSummary = getArchiveSummary(entry);
            folderCount += subFolderSummary.folderCount;
            fileCount += subFolderSummary.fileCount;
            totalSizeKB += subFolderSummary.totalSizeKB;
        }
    }
    return{folderCount, fileCount, totalSizeKB};
}

function findFilePath(folder, fileName, currentPath){
     if(!folder || folder.type !== "folder") {
        return null;
    }
    const basePath = currentPath === "" ? folder.name : currentPath + "/" + folder.name;
    for(let i=0;i<folder.entries.length;i++){
        const entry = folder.entries[i];
        const entryPath = basePath + "/" + entry.name;
        if(entry.type === "file" && entry.name === fileName){
            return entryPath;
        }
        if(entry.type === "folder"){
            const found = findFilePath(entry, fileName, entryPath);
            if(found){
                return found;
            }
        }
    }
    return null;
}
function collectFilesByExtension(folder, extension){
    if(!folder || folder.type !== "folder" || typeof extension !== "string") {
        return [];
    }
    const normalizedExt = extension.startsWith(".") ? extension.toLowerCase() : "." + extension.toLowerCase();
    const results = [];
    function traverse(currentFolder, currentPath){
        for (let i = 0; i < currentFolder.entries.length; i++){
            const entry = currentFolder.entries[i];
            const entryPath = currentPath + "/" + entry.name;
            if (entry.type === "file"){
                const entryExt = entry.extension ? entry.extension.toLowerCase() : "";
                if (entryExt === normalizedExt) {
                    results.push({ path: entryPath, sizeKB: entry.sizeKB });
                }
            }
            else if(entry.type === "folder"){
                traverse(entry, entryPath);
            }
        }
    }
    traverse(folder, "");
    return results;
}
