

import { useEffect, useState } from "react"
import UploadPopup from "./UploadPopup"
import VideoPlayer from "./VideoPlayer"
import ImageViewer from "./ImageViewer"
import MusicPlayer from "./MusicPlayer"
import "./css/FilesList.css"
import { AUTHSERVICE_INTEGRATION, FILE_ENDPOINTS, getAuthHeaders, setAuthHeader } from "../../config"
import { useAuth } from "../../context/AuthContext"
import InputPopup from "../InputPopup"
import { FaCog, FaDownload, FaUpload, FaFolderPlus } from "react-icons/fa"
import UserManagementPopup from "../authservice/UserManagementPopup"

const FilesList = () => {
    const [transferProgress, setTransferProgress] = useState(0)
    const [uploadedFiles, setUploadedFiles] = useState(0)
    const [isTransferring, setIsTransferring] = useState(false)
    const [collections, setCollections] = useState([])
    const [filteredCollections, setFilteredCollections] = useState([])
    const [files, setFiles] = useState([])
    const [folders, setFolders] = useState([])
    const [currentFolder, setCurrentFolder] = useState("")
    const [selectedCollection, setSelectedCollection] = useState(null)
    const [viewMode, setViewMode] = useState("grid") // "grid" or "list"
    const [searchTerm, setSearchTerm] = useState("")
    const [selectedVideoFile, setSelectedVideoFile] = useState(null)
    const [selectedImageFile, setSelectedImageFile] = useState(null)
    const [selectedAudioFile, setSelectedAudioFile] = useState(null)
    const [popupType, setPopupType] = useState("")
    const [displayPopout, setDisplayPopout] = useState(false)
    const [currentUserRole, setCurrentUserRole] = useState(AUTHSERVICE_INTEGRATION ? null : "OWNER")
    const { getAccessToken } = useAuth()
    

    const videoExtensions = ["mp4", "webm", "ogg"]
    const audioExtensions = ["mp3", "wav", "flac", "aac", "m4a", "ogg"]
    const imageExtensions = ["jpg", "jpeg", "png", "gif", "bmp", "webp", "svg", "ico", "avif"]

    useEffect(() => {
        fetchCollections()
    }, [])

    useEffect(() => {
        if (searchTerm.trim() === "") {
            setFilteredCollections(collections)
        } else {
            setFilteredCollections(
                collections.filter(c =>
                    c.name.toLowerCase().includes(searchTerm.toLowerCase())
                )
            )
        }
    }, [searchTerm, collections])

    const fetchCollections = async () => {
        const response = await fetch(FILE_ENDPOINTS.GET_ALL_COLLECTIONS, {
            method: "GET",
            headers: {
                ...getAuthHeaders(getAccessToken())
            }
        })
        const data = await response.json()
        setCollections(data)
        setFilteredCollections(data)
    }

    const createCollection = async (collectionName) => {
        const response = await fetch(FILE_ENDPOINTS.NEW_COLLECTION, {
            method: "POST",
            headers: {
                ...getAuthHeaders(getAccessToken()),
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ collectionName })
        })

        if(!response.ok) {
            const message = await response.json()
            alert(message.errorMessage)
            return false
        }

        const data = await response.text()
        if(data !== "New collection successfully created") {
            alert(data)
            return false
        }

        fetchCollections()
        return true
    }
    const getCurrentUserRole = async (collectionName) => {
        if(!AUTHSERVICE_INTEGRATION)
            return

        const response = await fetch(FILE_ENDPOINTS.GET_CURRENT_USER_ROLE, {
            method: "POST",
            headers: { ...getAuthHeaders(getAccessToken()), "Content-Type": "application/json" },
            body: JSON.stringify({ collectionName })
        })

        const data = await response.json()

        setCurrentUserRole(data)
    }

    const loadUsers = async () => {
        const response = await fetch(FILE_ENDPOINTS.GET_USERS_BY_COLLECTION,{
            method: "POST",
            headers: { 
                ...getAuthHeaders(getAccessToken()),
                "Content-Type": "application/json",
            },
            body: JSON.stringify({ collectionName: selectedCollection.name })
        })

        const data = await response.json()

        return data
    }

    const getAllRoles = async () => {
        const response = await fetch(`${FILE_ENDPOINTS.GET_ALL_ROLES}`, {
            headers: { ...getAuthHeaders(getAccessToken()) }
        })

        const data = await response.json()

        return data
    }

    const updateUserRole = async (username, newRole) => {
        const request = {
            collectionName: selectedCollection.name,
            username: username,
            role: newRole
        }

        const response = await fetch(`${FILE_ENDPOINTS.UPDATE_USER_ROLE}`, {
            method: "POST",
            headers: { 
                ...getAuthHeaders(getAccessToken()),
                "Content-Type": "application/json",
            },
            body: JSON.stringify(request)
        })

        if(!response.ok) {
            const data = await response.json()
            alert(data.errorMessage)
            return false
        }

        return true
    }

    const addUser = async (user) => {
        const request = {
            collectionName: selectedCollection.name,
            username: user.username,
            role: "READ"
        }

        const response = await fetch(`${FILE_ENDPOINTS.ADD_USER_TO_COLLECTION}`, {
            method: "POST",
            headers: { 
                ...getAuthHeaders(getAccessToken()),
                "Content-Type": "application/json",
            },
            body: JSON.stringify(request)
        })

        if(!response.ok) {
            const data = await response.json()
            alert(data.errorMessage)
            return false
        }

        loadUsers()
        return true
    }

    const deleteUser = async (user) => {
        const request = {
            collectionName: selectedCollection.name,
            username: user.username
        }

        const response = await fetch(`${FILE_ENDPOINTS.DELETE_USER_FROM_COLLECTION}`, {
            method: "POST",
            headers: { 
                ...getAuthHeaders(getAccessToken()),
                "Content-Type": "application/json",
            },
            body: JSON.stringify(request)
        })

        if(!response.ok) {
            const data = await response.json()
            alert(data.errorMessage)
            return false
        }

        loadUsers()
        return true
    }

    const fetchFiles = async (collectionName, folderPath = currentFolder) => {
        try {
            const response = await fetch(FILE_ENDPOINTS.GET_FOLDER, {
                method: "POST",
                headers: { ...getAuthHeaders(getAccessToken()), "Content-Type": "application/json" },
                body: JSON.stringify({ collectionName, folderPath })
            })
            if(!response.ok)
                throw new Error("Unable to load folder")
            const data = await response.json()
            setFiles(data.files)
            setFolders(data.folders)
        } catch (error) {
            console.error("Error fetching files", error)
        }
    }

    const handleCollectionSelect = (collection) => {
        setSelectedCollection(collection)
        setFiles([])
        setFolders([])
        setCurrentFolder("")
        fetchFiles(collection.name, "")
        getCurrentUserRole(collection.name)
    }

    const handleDownload = async (fileName) => {
        const xhr = new XMLHttpRequest()
        xhr.open(
            "POST",
            FILE_ENDPOINTS.DOWNLOAD
        )
        xhr.responseType = "blob"

        setAuthHeader(xhr, getAccessToken())
        xhr.setRequestHeader("Content-Type", "application/json")

        setIsTransferring(true)
        setTransferProgress(0)

        xhr.onprogress = (event) => {
            if (event.lengthComputable) {
                const percent = Math.round((event.loaded / event.total) * 100)
                setTransferProgress(percent)
            }
        }

        xhr.onload = () => {
            setIsTransferring(false)
            setTransferProgress(0)

            if (xhr.status >= 200 && xhr.status < 300) {
                const url = window.URL.createObjectURL(xhr.response)
                const a = document.createElement("a")
                a.href = url
                a.download = fileName.split("/").pop()
                document.body.appendChild(a)
                a.click()
                a.remove()
                window.URL.revokeObjectURL(url)
            } else {
                console.error("Download failed", xhr.responseText)
                alert("File download failed")
            }
        }

        xhr.onerror = () => {
            setIsTransferring(false)
            setTransferProgress(0)
            console.error("Download failed")
            alert("File download failed")
        }

        xhr.send(JSON.stringify({ collectionName: selectedCollection.name, fileName }))
    }

    const handleDownloadAll = async (folderPath) => {
        const xhr = new XMLHttpRequest()
        xhr.open(
            "POST",
            FILE_ENDPOINTS.DOWNLOAD_ALL
        )
        xhr.responseType = "blob"

        setAuthHeader(xhr, getAccessToken())
        xhr.setRequestHeader("Content-Type", "application/json")

        setIsTransferring(true)
        setTransferProgress(0)

        xhr.onprogress = (event) => {
            if (event.lengthComputable) {
                const percent = Math.round((event.loaded / event.total) * 100)
                setTransferProgress(percent)
            }
        }

        xhr.onload = () => {
            setIsTransferring(false)
            setTransferProgress(0)

            if (xhr.status >= 200 && xhr.status < 300) {
                const url = window.URL.createObjectURL(xhr.response)
                const a = document.createElement("a")
                a.href = url
                a.download = `${folderPath ? folderPath.split("/").pop() : selectedCollection.name}.zip`
                document.body.appendChild(a)
                a.click()
                a.remove()
                window.URL.revokeObjectURL(url)
            } else {
                console.error("Download failed", xhr.responseText)
                alert("File download failed")
            }
        }

        xhr.onerror = () => {
            setIsTransferring(false)
            setTransferProgress(0)
            console.error("Download failed")
            alert("File download failed")
        }

        xhr.send(JSON.stringify({ collectionName: selectedCollection.name, folderPath }))
    }

    const handleDelete = async (fileName) => {
        try {
            const response = await fetch(FILE_ENDPOINTS.DELETE, {
                method: "DELETE",
                headers: { ...getAuthHeaders(getAccessToken()), "Content-Type": "application/json" },
                body: JSON.stringify({ collectionName: selectedCollection.name, fileName })
            })

            if(!response.ok) {
                const message = await response.json()
                alert(message.errorMessage)
                return
            }

            fetchFiles(selectedCollection.name)
        } catch (error) {
            console.error("Delete failed", error)
        }
    }

    async function* readFolderEntry(entry, prefix = "") {
        const path = prefix ? prefix + "/" + entry.name : entry.name
        if(entry.isFile) {
            yield { fileEntry: entry, relativePath: path }
            return
        }
        let isEmpty = true
        const reader = entry.createReader()
        while(true) {
            const entries = await new Promise((resolve, reject) => reader.readEntries(resolve, reject))
            if(entries.length === 0)
                break
            isEmpty = false
            for(const child of entries)
                yield* readFolderEntry(child, path)
        }
        if(isEmpty)
            yield { folderPath: path }
    }

    const uploadQueue = async (entries, upload, createFolder, onProgress) => {
        const iterator = entries[Symbol.asyncIterator]?.() || entries[Symbol.iterator]()
        let failure = null
        let completed = 0
        const worker = async () => {
            while(!failure) {
                try {
                    const { value: entry, done } = await iterator.next()
                    if(done || failure)
                        return
                    if(entry.folderPath) {
                        await createFolder(entry.folderPath)
                    } else {
                        const file = entry.file || await new Promise((resolve, reject) =>
                            entry.fileEntry.file(resolve, reject))
                        if(failure)
                            return
                        await upload({ file, relativePath: entry.relativePath })
                        completed++
                        onProgress(completed)
                    }
                } catch(error) {
                    failure = failure || error
                }
            }
        }
        await Promise.all(Array.from({ length: 3 }, worker))
        if(failure)
            throw new Error(`${failure.message}. ${completed} files uploaded`)
    }

    const uploadFile = (entry) => new Promise((resolve, reject) => {
        const formData = new FormData()
        formData.append("file", entry.file)
        formData.append("collectionName", selectedCollection.name)
        formData.append("relativePath", entry.relativePath)
        const xhr = new XMLHttpRequest()
        xhr.open("POST", FILE_ENDPOINTS.UPLOAD)
        setAuthHeader(xhr, getAccessToken())
        xhr.onload = () => {
            if(xhr.status >= 200 && xhr.status < 300)
                resolve()
            else
                reject(new Error("Upload failed: " + entry.relativePath))
        }
        xhr.onerror = () => reject(new Error("Upload failed: " + entry.relativePath))
        xhr.send(formData)
    })

    const joinPath = path => currentFolder ? currentFolder + "/" + path : path

    const createFolder = async (folderPath) => {
        const response = await fetch(FILE_ENDPOINTS.CREATE_FOLDER, {
            method: "POST",
            headers: { ...getAuthHeaders(getAccessToken()), "Content-Type": "application/json" },
            body: JSON.stringify({ collectionName: selectedCollection.name, folderPath })
        })
        if(!response.ok)
            throw new Error("Unable to create folder: " + folderPath)
    }

    const uploadEntries = async (entries) => {
        setIsTransferring(true)
        setUploadedFiles(0)
        try {
            await uploadQueue(
                entries,
                entry => uploadFile({
                    ...entry, relativePath: joinPath(entry.relativePath)
                }),
                path => createFolder(joinPath(path)),
                setUploadedFiles
            )
            setPopupType(null)
        } catch(error) {
            alert(error.message)
        } finally {
            await fetchFiles(selectedCollection.name)
            setIsTransferring(false)
        }
    }

    const handleFileUpload = async (event) => {
        const selected = Array.from(event.target.files)
        event.target.value = ""
        if(selected.length)
            await uploadEntries(selected.map(file => ({
                file, relativePath: file.webkitRelativePath || file.name
            })))
    }

    const handleFolderDrop = async (event) => {
        event.preventDefault()
        if(isTransferring || currentUserRole === "READ")
            return
        const entries = Array.from(event.dataTransfer.items)
            .map(item => item.webkitGetAsEntry?.()).filter(Boolean)
        if(!entries.length) {
            const files = Array.from(event.dataTransfer.files || [])
            if(files.length)
                await uploadEntries(files.map(file => ({ file, relativePath: file.name })))
            else
                alert("Drag and drop is unavailable in this browser")
            return
        }
        const readEntries = async function* () {
            for(const entry of entries)
                yield* readFolderEntry(entry)
        }
        await uploadEntries(readEntries())
    }

    const selectFolder = path => {
        setFiles([])
        setFolders([])
        setCurrentFolder(path)
        fetchFiles(selectedCollection.name, path)
    }

    const deleteFolder = async (folderPath) => {
        if(!confirm("Delete this folder and all its contents: " + folderPath + "?"))
            return
        const response = await fetch(FILE_ENDPOINTS.DELETE_FOLDER, {
            method: "DELETE",
            headers: { ...getAuthHeaders(getAccessToken()), "Content-Type": "application/json" },
            body: JSON.stringify({ collectionName: selectedCollection.name, folderPath })
        })
        if(!response.ok) {
            alert("Unable to delete folder")
            return
        }
        fetchFiles(selectedCollection.name)
    }

    const deleteCollection = async () => {
        if(!confirm("Are you sure you want to delete collection: " + selectedCollection.name))
            return

        const response = await fetch(FILE_ENDPOINTS.DELETE_COLLECTION, {
            method: "DELETE",
            headers: { ...getAuthHeaders(getAccessToken()), "Content-Type": "application/json" },
            body: JSON.stringify({ collectionName: selectedCollection.name })
        })

        if(!response.ok) {
            const message = await response.json()
            alert(message.errorMessage)
            return
        }

        fetchCollections()
        setSelectedCollection("")
    }

    const getStreamUrl = (fileName) => `${FILE_ENDPOINTS.STREAM}?collectionName=${encodeURIComponent(selectedCollection.name)}&fileName=${encodeURIComponent(fileName)}`
    const handleVideo = (fileName) => setSelectedVideoFile(getStreamUrl(fileName))
    const handleImage = (fileName) => setSelectedImageFile(getStreamUrl(fileName))
    const handleAudio = (fileName) => setSelectedAudioFile(getStreamUrl(fileName))
    const closeVideo = () => setSelectedVideoFile(null)
    const closeImage = () => setSelectedImageFile(null)
    const closeAudio = () => setSelectedAudioFile(null)

    return (
        <div className="files-page">
            <div className={isTransferring ? "disabled-during-transfer" : ""}>
                {!selectedCollection && (
                    <>
                        <div className="collections-header">
                            <h2>Select a Collection</h2>
                            <input
                                type="text"
                                placeholder="Search collections..."
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="collection-search"
                            />
                            <div className="view-toggle">
                                <button onClick={() => setViewMode("grid")} className={viewMode === "grid" ? "active" : ""}>Grid</button>
                                <button onClick={() => setViewMode("list")} className={viewMode === "list" ? "active" : ""}>List</button>
                            </div>
                            <button className="collection-add-btn" onClick={() => setPopupType("create-collection")}>Create collection</button>
                        </div>

                        {viewMode === "grid" ? (
                            <div className="collection-grid">
                                {filteredCollections.map((collection, index) => (
                                    <div
                                        key={index}
                                        className="collection-card"
                                        onClick={() => handleCollectionSelect(collection)}
                                    >
                                        <div className="collection-icon">📁</div>
                                        <div className="collection-name">{collection.name}</div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <ul className="collection-list">
                                {filteredCollections.map((collection, index) => (
                                    <li key={index} onClick={() => handleCollectionSelect(collection)}>
                                        📁 {collection.name}
                                    </li>
                                ))}
                            </ul>
                        )}
                    </>
                )}

                {selectedCollection && (
                    <div className="files-list">
                        <div className="files-list-header">
                            <button onClick={() => currentFolder ? selectFolder(currentFolder.split("/").slice(0, -1).join("/")) : setSelectedCollection(null)}
                                className="back-button" aria-label="Back" title="Back">
                                <span aria-hidden="true">←</span><span className="back-button-label"> Back</span>
                            </button>
                            <h2>{selectedCollection.name}{currentFolder && " / " + currentFolder}</h2>
                            <div className="files-list-right-div">
                                {(currentUserRole !== "READ") && (
                                    <>
                                        <button onClick={() => handleDownloadAll()} className="file-button file-icon-button" aria-label="Download all" title="Download all">
                                            <FaDownload aria-hidden="true" />
                                        </button>
                                        <button onClick={() => setPopupType("upload")} className="file-button file-icon-button" aria-label="Upload" title="Upload">
                                            <FaUpload aria-hidden="true" />
                                        </button>
                                        <button onClick={() => setPopupType("create-folder")} className="file-button file-icon-button" aria-label="Create folder" title="Create folder">
                                            <FaFolderPlus aria-hidden="true" />
                                        </button>
                                    </>
                                )}
                                {(currentUserRole === "OWNER" || currentUserRole === "MANAGER") && (
                                    <div className="cog-wrapper">
                                        {selectedCollection && (
                                            <button className="file-button file-icon-button" aria-label="Settings" title="Settings"
                                                aria-expanded={displayPopout} aria-controls="file-popout-container" onClick={() => setDisplayPopout(!displayPopout)}>
                                                <FaCog data-testid="cog-icon" aria-hidden="true" />
                                            </button>
                                        )}

                                        {displayPopout && (
                                            <div id="file-popout-container" className="file-popout-container">
                                                {AUTHSERVICE_INTEGRATION && <button onClick={() => {
                                                        setPopupType("user-management") 
                                                        setDisplayPopout(false) 
                                                    }}>
                                                    Manage Users
                                                </button>
                                                }
                                                {currentUserRole === "OWNER" && (
                                                    <button onClick={() => {
                                                        deleteCollection()
                                                        setDisplayPopout(false)
                                                    }}>
                                                    Delete Collection
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>

                        {isTransferring && popupType !== "upload" && (
                            <div className="transfer-progress">
                                <progress
                                    className="progress-bar"
                                    value={transferProgress}
                                    max="100"
                                ></progress>
                                <span>{transferProgress}%</span>
                            </div>
                        )}

                        <ul>
                            {folders.map(folder => (
                                <li key={folder} className="file-item">
                                    <button className="folder-link" onClick={() => selectFolder(folder)}>📁 {folder.split("/").pop()}</button>
                                    <div className="file-item-button-div">
                                        <button onClick={() => handleDownloadAll(folder)} className="download-btn">Download</button>
                                        {currentUserRole !== "READ" && <button onClick={() => deleteFolder(folder)} className="file-delete-btn">Delete</button>}
                                    </div>
                                </li>
                            ))}
                            {files.map((file, index) => {
                                const fileExtension = file.split('.').pop().toLowerCase()
                                const isVideo = videoExtensions.includes(fileExtension)
                                const isImage = imageExtensions.includes(fileExtension)
                                const isAudio = audioExtensions.includes(fileExtension)

                                return(
                                    <li key={index} className="file-item">
                                        <span>{file.split("/").pop()}</span>
                                        <div className="file-item-button-div">
                                            {isVideo && <button onClick={() => handleVideo(file)} className="stream-btn">Stream</button>}
                                            {isImage && <button onClick={() => handleImage(file)} className="view-btn">View</button>}
                                            {isAudio && <button onClick={() => handleAudio(file)} className="listen-btn">Listen</button>}
                                            <button onClick={() => handleDownload(file)} className="download-btn">Download</button>
                                            {(currentUserRole !== "READ") && <button onClick={() => handleDelete(file)} className="file-delete-btn">Delete</button>}
                                        </div>
                                    </li>
                                )
                            })}
                        </ul>
                        
                        {selectedVideoFile && <VideoPlayer videoUrl={selectedVideoFile} onClose={closeVideo} />}
                        {selectedImageFile && <ImageViewer imageUrl={selectedImageFile} onClose={closeImage} />}
                        {selectedAudioFile && <MusicPlayer audioUrl={selectedAudioFile} onClose={closeAudio} />}
                    </div>
                )}

                {popupType === "create-folder" && (
                    <InputPopup
                        label="Create a new folder"
                        inputs={[{ name: "folderName", labelValue: "Folder name" }]}
                        onSubmit={async values => {
                            if(!values.folderName || /[\\/]/.test(values.folderName) || [".", ".."].includes(values.folderName)) {
                                alert("Enter a folder name without path separators")
                                return false
                            }
                            try {
                                await createFolder(joinPath(values.folderName))
                                await fetchFiles(selectedCollection.name)
                                return true
                            } catch(error) {
                                alert(error.message)
                                return false
                            }
                        }}
                        onClose={() => setPopupType(null)}
                    />
                )}
                {/* Create collection popup */}
                {popupType === "create-collection" && (
                    <InputPopup
                        label={"Create a new collection"}
                        inputs={[
                            { name: "collectionName", labelValue: "Collection name" }
                        ]}
                        onSubmit={(values) => createCollection(values.collectionName)}
                        onClose={() => setPopupType(null)}
                    />
                )}

                {AUTHSERVICE_INTEGRATION && popupType === "user-management" && (
                    <UserManagementPopup
                        onClose={() => setPopupType(null)}
                        loadUsers={() => loadUsers()}
                        addUser={(user) => addUser(user)}
                        deleteUser={(user) => deleteUser(user)}
                        getAllRoles={() => getAllRoles()}
                        updateUserRole={(username, newRole) => updateUserRole(username, newRole)}
                    />
                )}
            </div>
            {popupType === "upload" && currentUserRole !== "READ" && (
                <UploadPopup
                    onFilesSelected={handleFileUpload}
                    onDrop={handleFolderDrop}
                    onClose={() => setPopupType(null)}
                    isTransferring={isTransferring}
                    uploadedFiles={uploadedFiles}
                />
            )}
        </div>
    )
}

export default FilesList
