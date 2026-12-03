

import { render, screen, fireEvent, waitFor } from "@testing-library/react"
import "@testing-library/jest-dom"
import { vi } from "vitest"
import FilesList from "../../components/fileservice/FilesList"

// Mock AuthContext
vi.mock("../../context/AuthContext", () => ({
  useAuth: () => ({
    getAccessToken: () => "mock-token"
  })
}))

describe("FilesList", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    global.fetch = vi.fn()
    window.alert = vi.fn()
  })

  test("fetches and displays collections", async () => {
    global.fetch.mockResolvedValueOnce({
      json: async () => [{ name: "Collection A" }, { name: "Collection B" }],
    })

    render(<FilesList />)

    await waitFor(() => {
      expect(screen.getByText("Collection A")).toBeInTheDocument()
      expect(screen.getByText("Collection B")).toBeInTheDocument()
    })
  })

  test("filters collections by search term", async () => {
    global.fetch.mockResolvedValueOnce({
      json: async () => [{ name: "Music" }, { name: "Photos" }],
    })

    render(<FilesList />)

    await waitFor(() => {
      expect(screen.getByText("Music")).toBeInTheDocument()
      expect(screen.getByText("Photos")).toBeInTheDocument()
    })

    fireEvent.change(screen.getByPlaceholderText(/search collections/i), {
      target: { value: "music" },
    })

    await waitFor(() => {
      expect(screen.getByText("Music")).toBeInTheDocument()
      expect(screen.queryByText("Photos")).not.toBeInTheDocument()
    })
  })

  test("selecting a collection fetches files and role", async () => {
    // collections fetch
    global.fetch
      .mockResolvedValueOnce({
        json: async () => [{ name: "MyCollection" }],
      })
      // files fetch
      .mockResolvedValueOnce({
        ok: true, json: async () => ({ folders: [], files: ["song.mp3", "movie.mp4"] }),
      })
      // role fetch
      .mockResolvedValueOnce({
        json: async () => "OWNER",
      })

    render(<FilesList />)

    const collection = await screen.findByText("MyCollection")
    fireEvent.click(collection)

    await waitFor(() => {
      expect(screen.getByText("song.mp3")).toBeInTheDocument()
      expect(screen.getByText("movie.mp4")).toBeInTheDocument()
    })
  })

  test("opens create collection popup", async () => {
    global.fetch.mockResolvedValueOnce({ ok: true, json: async () => [] })

    render(<FilesList />)

    const button = screen.getByRole("button", { name: /create collection/i })
    fireEvent.click(button)

    expect(await screen.findByText(/create a new collection/i)).toBeInTheDocument()
  })

  test("shows upload button when user role is not READ", async () => {
    global.fetch
      .mockResolvedValueOnce({
        json: async () => [{ name: "UploadTest" }],
      })
      .mockResolvedValueOnce({
        ok: true, json: async () => ({ folders: [], files: ["test.txt"] }),
      })
      .mockResolvedValueOnce({
        json: async () => "MANAGER",
      })

    render(<FilesList />)

    const collection = await screen.findByText("UploadTest")
    fireEvent.click(collection)

    await waitFor(() => {
      expect(screen.getByRole("button", { name: /^upload$/i })).toBeInTheDocument()
    })
  })

  test("does not remove file when deletion fails", async () => {
    global.fetch
      .mockResolvedValueOnce({ json: async () => [{ name: "MyCollection" }] })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ folders: [], files: ["test.txt"] }) })
      .mockResolvedValueOnce({ json: async () => "OWNER" })
      .mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({ errorMessage: "Unable to delete file" }) })

    render(<FilesList />)

    fireEvent.click(await screen.findByText("MyCollection"))
    await screen.findByText("test.txt")
    fireEvent.click(screen.getByRole("button", { name: "Delete" }))

    await waitFor(() => expect(window.alert).toHaveBeenCalledWith("Unable to delete file"))
    expect(screen.getByText("test.txt")).toBeInTheDocument()
    expect(global.fetch).toHaveBeenCalledTimes(4)
  })
  test("browses a nested folder while retaining full file paths", async () => {
    global.fetch
      .mockResolvedValueOnce({ json: async () => [{ name: "Documents" }] })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ folders: ["Photos"], files: [] }) })
      .mockResolvedValueOnce({ json: async () => "OWNER" })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ folders: [], files: ["Photos/readme.txt"] }) })
    render(<FilesList />)
    fireEvent.click(await screen.findByText("Documents"))
    fireEvent.click(await screen.findByText("📁 Photos"))
    expect(await screen.findByText("readme.txt")).toBeInTheDocument()
    expect(global.fetch.mock.calls[3][1].body).toBe(JSON.stringify({ collectionName: "Documents", folderPath: "Photos" }))
  })

  test("uses one Upload modal and does not accept drops on the main page", async () => {
    global.fetch
      .mockResolvedValueOnce({ json: async () => [{ name: "Documents" }] })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ folders: [], files: [] }) })
      .mockResolvedValueOnce({ json: async () => "OWNER" })
    const { container } = render(<FilesList />)
    fireEvent.click(await screen.findByText("Documents"))
    await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(3))
    expect(screen.queryByText("Upload folder")).not.toBeInTheDocument()
    expect(screen.queryByText("Drag files or folders here")).not.toBeInTheDocument()
    fireEvent.drop(container.querySelector(".files-list"), { dataTransfer: { items: [], files: [] } })
    expect(global.fetch).toHaveBeenCalledTimes(3)
    fireEvent.click(screen.getByRole("button", { name: "Upload", exact: true }))
    expect(screen.getByRole("dialog")).toBeInTheDocument()
    fireEvent.click(screen.getByRole("button", { name: "Close" }))
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
  })

  test("read-only users can download a folder by its complete path", async () => {
    const send = vi.fn()
    vi.stubGlobal("XMLHttpRequest", class {
      open = vi.fn()
      setRequestHeader = vi.fn()
      send = send
    })
    try {
      global.fetch
        .mockResolvedValueOnce({ json: async () => [{ name: "Documents" }] })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ folders: ["Projects/Reports"], files: [] }) })
        .mockResolvedValueOnce({ json: async () => "READ" })
      render(<FilesList />)
      fireEvent.click(await screen.findByText("Documents"))
      await screen.findByText("📁 Reports")
      await waitFor(() => expect(screen.queryByRole("button", { name: "Delete", exact: true })).not.toBeInTheDocument())
      fireEvent.click(screen.getByRole("button", { name: "Download", exact: true }))
      expect(send).toHaveBeenCalledWith(JSON.stringify({ collectionName: "Documents", folderPath: "Projects/Reports" }))
    } finally {
      vi.unstubAllGlobals()
    }
  })

  test("streams a dropped folder into the current folder and explicitly creates only empty folders", async () => {
    const uploads = []
    vi.stubGlobal("XMLHttpRequest", class {
      status = 200
      open = vi.fn()
      setRequestHeader = vi.fn()
      send = body => {
        uploads.push(body)
        queueMicrotask(() => this.onload())
      }
    })
    try {
      global.fetch
        .mockResolvedValueOnce({ json: async () => [{ name: "Documents" }] })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ folders: ["Parent"], files: [] }) })
        .mockResolvedValueOnce({ json: async () => "OWNER" })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ folders: [], files: [] }) })
        .mockResolvedValueOnce({ ok: true })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ folders: ["Parent/Dropped"], files: [] }) })
      render(<FilesList />)
      fireEvent.click(await screen.findByText("Documents"))
      fireEvent.click(await screen.findByText("📁 Parent"))
      await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(4))
      fireEvent.click(screen.getByRole("button", { name: "Upload", exact: true }))
      const file = new File(["hello"], "hello.txt")
      const directory = (name, children) => ({ name, isFile: false, createReader: () => {
        let read = false
        return { readEntries: resolve => {
          resolve(read ? [] : children)
          read = true
        } }
      } })
      const root = directory("Dropped", [
        { name: file.name, isFile: true, file: resolve => resolve(file) },
        directory("Empty", [])
      ])
      fireEvent.drop(screen.getByText("Drag files or folders here").parentElement, {
        dataTransfer: { items: [{ webkitGetAsEntry: () => root }] }
      })
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
      expect(uploads).toHaveLength(1)
      expect(uploads[0].get("collectionName")).toBe("Documents")
      expect(uploads[0].get("relativePath")).toBe("Parent/Dropped/hello.txt")
      expect(uploads[0].get("file")).toBe(file)
      expect(JSON.parse(global.fetch.mock.calls[4][1].body)).toEqual({
        collectionName: "Documents", folderPath: "Parent/Dropped/Empty"
      })
      expect(global.fetch).toHaveBeenCalledTimes(6)
      expect(window.alert).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

  test.each(["picker", "drop"])("uploads multiple files using the %s", async mode => {
    const uploads = []
    vi.stubGlobal("XMLHttpRequest", class {
      status = 200
      open = vi.fn()
      setRequestHeader = vi.fn()
      send = body => {
        uploads.push(body.get("relativePath"))
        queueMicrotask(() => this.onload())
      }
    })
    try {
      global.fetch
        .mockResolvedValueOnce({ json: async () => [{ name: "Documents" }] })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ folders: [], files: [] }) })
        .mockResolvedValueOnce({ json: async () => "OWNER" })
        .mockResolvedValueOnce({ ok: true, json: async () => ({ folders: [], files: ["a.txt", "b.txt"] }) })
      render(<FilesList />)
      fireEvent.click(await screen.findByText("Documents"))
      await waitFor(() => expect(global.fetch).toHaveBeenCalledTimes(3))
      fireEvent.click(screen.getByRole("button", { name: "Upload", exact: true }))
      const files = [new File(["a"], "a.txt"), new File(["b"], "b.txt")]
      if(mode === "picker")
        fireEvent.change(screen.getByLabelText("Choose files to upload"), { target: { files } })
      else
        fireEvent.drop(screen.getByText("Drag files or folders here").parentElement, { dataTransfer: { items: [], files } })
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument())
      expect(uploads).toEqual(["a.txt", "b.txt"])
      expect(global.fetch).toHaveBeenCalledTimes(4)
      expect(window.alert).not.toHaveBeenCalled()
    } finally {
      vi.unstubAllGlobals()
    }
  })

})
