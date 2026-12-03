import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import { describe, test, expect, vi, beforeEach, afterEach } from "vitest"
import FilesList from "../../components/fileservice/FilesList"
import { FILE_ENDPOINTS } from "../../config"

vi.mock("../../context/AuthContext", () => ({
    useAuth: () => ({ getAccessToken: () => "mock-token" })
}))

const directory = (name, batches) => ({ name, isFile: false,
    createReader: () => ({ readEntries: resolve => resolve(batches.shift() || []) }) })
const file = name => ({ name, isFile: true, file: resolve => resolve(new File(["hello"], name)) })

describe("folder traversal and upload queue", () => {
    let requests
    let createdFolders
    let onUpload
    let rejectFolders

    const completeUpload = (request, status = 200) => {
        request.completed = true
        request.xhr.status = status
        request.xhr.onload()
    }

    beforeEach(() => {
        requests = []
        createdFolders = []
        rejectFolders = false
        onUpload = request => queueMicrotask(() => completeUpload(request))
        vi.stubGlobal("alert", vi.fn())
        vi.stubGlobal("fetch", vi.fn(async (url, options) => {
            if(url === FILE_ENDPOINTS.GET_ALL_COLLECTIONS)
                return { json: async () => [{ name: "Documents" }] }
            if(url === FILE_ENDPOINTS.GET_CURRENT_USER_ROLE)
                return { json: async () => "OWNER" }
            if(url === FILE_ENDPOINTS.GET_FOLDER)
                return { ok: true, json: async () => ({ folders: ["Root"], files: [] }) }
            if(url === FILE_ENDPOINTS.CREATE_FOLDER) {
                createdFolders.push(JSON.parse(options.body).folderPath)
                return { ok: !rejectFolders }
            }
            throw new Error("Unexpected request: " + url)
        }))
        vi.stubGlobal("XMLHttpRequest", class {
            open = vi.fn()
            setRequestHeader = vi.fn()
            send = body => {
                const request = { xhr: this, relativePath: body.get("relativePath"), completed: false }
                requests.push(request)
                onUpload(request)
            }
        })
    })

    afterEach(() => {
        vi.unstubAllGlobals()
    })

    const openUpload = async () => {
        render(<FilesList />)
        fireEvent.click(await screen.findByText("Documents"))
        await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(3))
        fireEvent.click(screen.getByRole("button", { name: "Upload", exact: true }))
    }

    const drop = (...entries) => fireEvent.drop(screen.getByText("Drag files or folders here").parentElement, {
        dataTransfer: { items: entries.map(entry => ({ webkitGetAsEntry: () => entry })) }
    })

    const waitForCompletion = () => waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())

    test("reads every directory batch and preserves empty directories", async () => {
        await openUpload()
        const first = Array.from({ length: 100 }, (_, i) => file(i + ".txt"))
        drop(directory("Root", [first, [directory("Empty", [[]]), file("last.txt")], []]))
        await waitForCompletion()
        expect(createdFolders).toEqual(["Root/Empty"])
        expect(requests).toHaveLength(101)
        expect(requests[100].relativePath).toBe("Root/last.txt")
    })

    test("limits concurrency and waits for in-flight requests after failure", async () => {
        onUpload = () => {}
        await openUpload()
        drop(directory("Root", [Array.from({ length: 10 }, (_, i) => file(i + ".txt")), []]))
        await waitFor(() => expect(requests).toHaveLength(3))
        completeUpload(requests[0], 409)
        expect(window.alert).not.toHaveBeenCalled()
        completeUpload(requests[1])
        completeUpload(requests[2])
        await waitFor(() => expect(window.alert).toHaveBeenCalledWith("Upload failed: Root/0.txt. 2 files uploaded"))
        expect(requests).toHaveLength(3)
        expect(requests.every(request => request.completed)).toBe(true)
    })

    test("reports completed file counts and uploads zero-byte files", async () => {
        onUpload = () => {}
        await openUpload()
        fireEvent.change(screen.getByLabelText("Choose files to upload"), {
            target: { files: [new File([], "empty.txt"), new File(["hello"], "hello.txt")] }
        })
        await waitFor(() => expect(requests).toHaveLength(2))
        completeUpload(requests[0])
        expect(await screen.findByText("Uploading… 1 files uploaded")).toBeInTheDocument()
        completeUpload(requests[1])
        await waitForCompletion()
        expect(requests.map(request => request.relativePath)).toEqual(["empty.txt", "hello.txt"])
    })

    test("starts another upload without waiting for a slower worker", async () => {
        onUpload = request => {
            if(request.relativePath !== "Root/0.txt")
                queueMicrotask(() => completeUpload(request))
        }
        await openUpload()
        drop(directory("Root", [Array.from({ length: 6 }, (_, i) => file(i + ".txt")), []]))
        await waitFor(() => expect(requests).toHaveLength(6))
        expect(requests[0].completed).toBe(false)
        expect(screen.getByRole("dialog")).toBeInTheDocument()
        completeUpload(requests[0])
        await waitForCompletion()
    })

    test("processes 40560 files without resolving all their File objects upfront", async () => {
        let filesRead = 0
        let filesUploaded = 0
        let maximumOutstanding = 0
        const payload = new File(["hello"], "payload.txt")
        const root = {
            name: "Root", isFile: false,
            createReader: () => {
                let nextIndex = 0
                return { readEntries: resolve => {
                    const entries = []
                    for(let count = 0; count < 100 && nextIndex < 40560; count++) {
                        const name = nextIndex++ + ".txt"
                        entries.push({ name, isFile: true, file: resolve => {
                            filesRead++
                            maximumOutstanding = Math.max(maximumOutstanding, filesRead - filesUploaded)
                            resolve(payload)
                        } })
                    }
                    resolve(entries)
                } }
            }
        }
        onUpload = request => queueMicrotask(() => {
            filesUploaded++
            completeUpload(request)
        })
        await openUpload()
        drop(root)
        await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument(), { timeout: 30000 })
        expect(filesUploaded).toBe(40560)
        expect(maximumOutstanding).toBeLessThanOrEqual(3)
        expect(createdFolders).toEqual([])
    }, 30000)

    test("preserves nested empty folders and a completely empty root", async () => {
        await openUpload()
        drop(directory("Root", [[directory("Nested", [[directory("Empty", [[]])], []])], []]),
            directory("EmptyRoot", [[]]))
        await waitForCompletion()
        expect(createdFolders.sort()).toEqual(["EmptyRoot", "Root/Nested/Empty"])
        expect(requests).toHaveLength(0)
    })

    test("reports directory read failures after active uploads settle", async () => {
        onUpload = () => {}
        await openUpload()
        const brokenFolder = { name: "Broken", isFile: false,
            createReader: () => ({ readEntries: (_, reject) => reject(new Error("Permission denied")) }) }
        drop(directory("Root", [[file("first.txt"), brokenFolder], []]))
        await waitFor(() => expect(requests).toHaveLength(1))
        expect(window.alert).not.toHaveBeenCalled()
        completeUpload(requests[0])
        await waitFor(() => expect(window.alert).toHaveBeenCalledWith("Permission denied. 1 files uploaded"))
    })

    test("reports file read and empty folder creation failures", async () => {
        await openUpload()
        drop({ name: "bad.txt", isFile: true, file: (_, reject) => reject(new Error("File unavailable")) })
        await waitFor(() => expect(window.alert).toHaveBeenCalledWith("File unavailable. 0 files uploaded"))
        expect(requests).toHaveLength(0)
        await waitFor(() => expect(screen.getByRole("button", { name: "Choose files" })).toBeEnabled())
        rejectFolders = true
        drop(directory("Empty", [[]]))
        await waitFor(() => expect(window.alert).toHaveBeenCalledWith("Unable to create folder: Empty. 0 files uploaded"))
    })
})
